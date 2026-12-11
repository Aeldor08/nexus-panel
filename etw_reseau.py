"""Débit réseau par appli : octets reçus et envoyés par chaque processus, lus dans le traçage de Windows (ETW).

Windows ne donne ces chiffres qu'au fournisseur « Microsoft-Windows-Kernel-Network », et seul un administrateur
peut démarrer une session de traçage. Sur demande (onglet Réseau), et après UNE autorisation de Windows :
- une tâche planifiée « \\NEXUS\\Reseau » (ton compte, autorisations maximales, sans déclencheur, sans fenêtre)
  démarre la session « NEXUS-reseau ». Elle ne lance que PowerShell de Windows, avec un script écrit dans la tâche
  elle-même (modifiable par un administrateur seulement) : aucun fichier de NEXUS ne tourne en administrateur ;
- ton compte reçoit le seul droit de LIRE cette session (EventAccessControl, TRACELOG_ACCESS_REALTIME).
NEXUS, sans droits particuliers, lit alors les événements pendant que l'onglet Réseau est ouvert ; si la session
n'existe pas (après un redémarrage), il lance la tâche (schtasks /run), sans fenêtre d'autorisation.
Désactiver arrête la session, supprime la tâche et retire le droit de lecture (une autorisation aussi).
"""

from __future__ import annotations

import ctypes
import ctypes.wintypes as wt
import os
import struct
import threading
import time

import demarrage

NOM_SESSION = "NEXUS-reseau"
GUID_SESSION = "b6519d11-d244-4178-842a-08d42537c275"  # propre à NEXUS : son droit de lecture ne sert qu'ici
GUID_KNET = "7dd42a49-5329-4832-8dfd-43d979153a88"  # Microsoft-Windows-Kernel-Network
MOTS_CLES = 0x30  # IPv4 et IPv6
TACHE = r"\NEXUS\Reseau"

# Identifiants des événements de Kernel-Network qui portent des octets : envoi / réception, TCP et UDP, IPv4 et IPv6
ENVOI = {10, 26, 42, 58}
RECEPTION = {11, 27, 43, 59}
IPV6 = {26, 27, 58, 59}

ERREUR_ACCES = 5
SESSION_ABSENTE = 4201  # ERROR_WMI_INSTANCE_NOT_FOUND
RELANCE_S = 30.0  # session absente : la tâche est relancée au plus toutes les 30 s


# --------------------------------------------------------------------------- #
#  Lecture d'un événement (fonction pure, testée dans outils/tests/test_trafic.py)
# --------------------------------------------------------------------------- #
def lire_evenement(event_id: int, data: bytes) -> tuple[int, int, bool] | None:
    """(pid, octets, reçu ?) d'un événement Kernel-Network, ou None : autre événement, ou trafic interne au PC
    (127.0.0.1, ::1 : NEXUS et son navigateur, par exemple), qui ne passe pas par la carte réseau."""
    recu = event_id in RECEPTION
    if not recu and event_id not in ENVOI:
        return None
    if event_id in IPV6:
        if len(data) < 24:
            return None
        pid, octets = struct.unpack_from("<II", data)
        dst = data[8:24]
        if dst == b"\0" * 15 + b"\1" or (dst[:12] == b"\0" * 10 + b"\xff\xff" and dst[12] == 127):
            return None
    else:
        if len(data) < 12:
            return None
        pid, octets = struct.unpack_from("<II", data)
        if data[8] == 127:
            return None
    return pid, octets, recu


# --------------------------------------------------------------------------- #
#  Mise en place (administrateur, une fois) : scripts PowerShell
# --------------------------------------------------------------------------- #
# Fonctions Windows appelées depuis PowerShell SANS compiler de code : Add-Type écrirait un .cs et une .dll dans le
# dossier temporaire de l'utilisateur, puis les chargerait dans le PowerShell administrateur (un programme ordinaire
# pourrait les remplacer entre-temps). Ici les appels sont déclarés en mémoire (Reflection.Emit), et les modules
# PowerShell ne sont cherchés que dans le dossier de Windows (pas dans « Documents », modifiable sans droits).
# EVENT_TRACE_PROPERTIES (120 octets en 64 bits) est rempli à la main, suivi de la place pour le nom de la session.
_PS_ETW = (
    r"""
$env:PSModulePath = [IO.Path]::Combine($PSHOME, 'Modules')
$ErrorActionPreference = 'Stop'
$M = [Runtime.InteropServices.Marshal]
$ab = [AppDomain]::CurrentDomain.DefineDynamicAssembly([Reflection.AssemblyName]::new('NexusEtw'), [Reflection.Emit.AssemblyBuilderAccess]::Run)
$tb = $ab.DefineDynamicModule('NexusEtw').DefineType('NexusEtw', 'Public, Class, Abstract, Sealed')
$fonctions = @(
  @('StartTraceW', @([UInt64].MakeByRefType(), [String], [IntPtr])),
  @('ControlTraceW', @([UInt64], [String], [IntPtr], [UInt32])),
  @('EnableTraceEx2', @([UInt64], [Guid].MakeByRefType(), [UInt32], [Byte], [UInt64], [UInt64], [UInt32], [IntPtr])),
  @('EventAccessControl', @([Guid].MakeByRefType(), [UInt32], [IntPtr], [UInt32], [Byte]))
)
foreach ($f in $fonctions) {
  $mb = $tb.DefinePInvokeMethod($f[0], 'advapi32.dll', 'Public, Static, PinvokeImpl', 'Standard', [UInt32], [Type[]]$f[1], 'Winapi', 'Unicode')
  $mb.SetImplementationFlags('PreserveSig')
}
$E = $tb.CreateType()
$NOM = '@NOM@'; $SESSION = [Guid]'@SESSION@'; $KNET = [Guid]'@KNET@'
function Proprietes {
  $taille = 120 + 1024
  $p = $M::AllocHGlobal($taille)
  $M::Copy([byte[]]::new($taille), 0, $p, $taille)
  $M::WriteInt32($p, 0, $taille)
  $M::Copy($SESSION.ToByteArray(), 0, [IntPtr]::Add($p, 24), 16)
  $M::WriteInt32($p, 40, 1)          # horloge : QueryPerformanceCounter
  $M::WriteInt32($p, 44, 0x20000)    # WNODE_FLAG_TRACED_GUID
  $M::WriteInt32($p, 48, 64); $M::WriteInt32($p, 52, 4); $M::WriteInt32($p, 56, 16)   # tampons (Ko, min, max)
  $M::WriteInt32($p, 64, 0x100)      # temps réel
  $M::WriteInt32($p, 68, 1)          # envoi des événements chaque seconde
  $M::WriteInt32($p, 116, 120)       # position du nom
  return $p
}
function Demarrer {
  $p = Proprietes
  try {
    $h = [UInt64]0
    $r = $E::StartTraceW([ref]$h, $NOM, $p)
    if ($r -eq 183) { $r = $E::ControlTraceW(0, $NOM, $p, 0); $h = [UInt64]$M::ReadInt64($p, 8) }   # déjà là : on la reprend
    if ($r -ne 0) { return $r }
    $g = $KNET
    return $E::EnableTraceEx2($h, [ref]$g, 1, 5, @MOTS@, 0, 0, [IntPtr]::Zero)
  } finally { $M::FreeHGlobal($p) }
}
function Arreter {
  $p = Proprietes
  try { return $E::ControlTraceW(0, $NOM, $p, 1) } finally { $M::FreeHGlobal($p) }
}
function DroitLecture([string]$compte) {
  # ajout au descripteur de la session NEXUS : lecture en temps réel (0x400) et consultation (0x1), rien d'autre
  $sid = [Security.Principal.NTAccount]::new($compte).Translate([Security.Principal.SecurityIdentifier])
  $b = [byte[]]::new($sid.BinaryLength); $sid.GetBinaryForm($b, 0)
  $ps = $M::AllocHGlobal($b.Length); $M::Copy($b, 0, $ps, $b.Length)
  try { $g = $SESSION; return $E::EventAccessControl([ref]$g, 2, $ps, 0x401, 1) } finally { $M::FreeHGlobal($ps) }
}
""".replace("@NOM@", NOM_SESSION)
    .replace("@SESSION@", GUID_SESSION)
    .replace("@KNET@", GUID_KNET)
    .replace("@MOTS@", str(MOTS_CLES))
)

_CLE_SECURITE = r"HKLM:\SYSTEM\CurrentControlSet\Control\WMI\Security"
# Version du script de la tâche, notée dans sa description : une tâche plus ancienne n'est plus lancée, NEXUS
# propose de la mettre à jour (une autorisation). v2 : plus de code compilé dans le dossier temporaire.
TACHE_VERSION = 2


def _script_demarrer() -> str:
    """Script lancé par la tâche planifiée : démarre la session, ou la reprend si elle existe."""
    return "# NEXUS : démarre la session de traçage réseau « NEXUS-reseau » (débit par appli). Voir etw_reseau.py.\n" + _PS_ETW + "exit (Demarrer)\n"


def dossier_script() -> str:
    """Dossier du script de la tâche : dans Program Files, que seul un administrateur peut modifier (un programme
    ordinaire ne peut donc pas changer ce que la tâche lance avec les droits administrateur). Pas de script encodé
    dans la tâche elle-même : Windows Defender bloque cette forme, typique des logiciels malveillants."""
    return os.path.join(os.path.dirname(str(demarrage.dossier_protege())), "Reseau")


def fichier_script() -> str:
    return os.path.join(dossier_script(), "demarrer-session.ps1")


def _journal_erreur(chemin: str) -> str:
    """Le script administrateur note son erreur dans un fichier (lu ensuite par NEXUS, pour la montrer)."""
    return f"trap {{ [IO.File]::WriteAllText({demarrage._ps(chemin)}, ($_ | Out-String)); exit 1 }}\n"


def _fichier_erreur() -> str:
    import tempfile

    return os.path.join(tempfile.gettempdir(), "nexus-reseau-erreur.txt")


def _script_activer(utilisateur: str, journal: str = "") -> str:
    ps = _powershell()
    return (
        (_journal_erreur(journal) if journal else "")
        + _PS_ETW
        + f"""
# droit de lecture de la session NEXUS (et rien d'autre) : on repart du descripteur par défaut, sans doublon
Remove-ItemProperty -Path {demarrage._ps(_CLE_SECURITE)} -Name '{GUID_SESSION}' -ErrorAction SilentlyContinue
if ((DroitLecture {demarrage._ps(utilisateur)}) -ne 0) {{ exit 10 }}
# script de la tâche, en clair, dans un dossier protégé (UTF-8 avec BOM pour PowerShell 5)
New-Item -ItemType Directory -Force -Path {demarrage._ps(dossier_script())} | Out-Null
[IO.File]::WriteAllText({demarrage._ps(fichier_script())}, @'
{_script_demarrer()}'@, [Text.Encoding]::UTF8)
$a = New-ScheduledTaskAction -Execute {demarrage._ps(ps)} -Argument {demarrage._ps('-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + fichier_script() + '"')}
$p = New-ScheduledTaskPrincipal -UserId {demarrage._ps(utilisateur)} -LogonType S4U -RunLevel Highest
$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::FromMinutes(2)) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Reseau' -TaskPath '\\NEXUS\\' -Action $a -Principal $p -Settings $s -Description 'Lancé par NEXUS : démarre la session de traçage réseau de Windows (débit par appli). Ne lance que PowerShell de Windows. [v{TACHE_VERSION}]' -Force | Out-Null
if ((Demarrer) -ne 0) {{ exit 11 }}
exit 0
"""
    )


def _script_desactiver(journal: str = "") -> str:
    return (
        (_journal_erreur(journal) if journal else "")
        + _PS_ETW
        + f"""
$ErrorActionPreference = 'SilentlyContinue'
Arreter | Out-Null
Unregister-ScheduledTask -TaskName 'Reseau' -TaskPath '\\NEXUS\\' -Confirm:$false
Remove-ItemProperty -Path {demarrage._ps(_CLE_SECURITE)} -Name '{GUID_SESSION}'
Remove-Item -LiteralPath {demarrage._ps(dossier_script())} -Recurse -Force
$parent = {demarrage._ps(os.path.dirname(dossier_script()))}
if ((Test-Path -LiteralPath $parent) -and -not (Get-ChildItem -LiteralPath $parent -Force)) {{ Remove-Item -LiteralPath $parent -Force }}
if (Get-ScheduledTask -TaskName 'Reseau' -TaskPath '\\NEXUS\\') {{ exit 1 }}
exit 0
"""
    )


def _powershell() -> str:
    return str(os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe"))


_tache_cache: dict = {"t": 0.0, "v": None}


def version_dans(xml: str) -> int | None:
    """Version notée « [vN] » dans la définition de la tâche (1 : tâche d'avant les versions)."""
    import re

    m = re.search(r"\[v(\d+)\]", xml)
    return int(m.group(1)) if m else 1


def tache_version(cache_s: float = 15.0) -> int | None:
    """None si la tâche n'existe pas, sinon la version de son script."""
    if os.name != "nt":
        return None
    if time.monotonic() - _tache_cache["t"] > cache_s:
        try:
            r = demarrage._schtasks("/query", "/tn", TACHE, "/xml")
            v = version_dans(r.stdout or "") if r.returncode == 0 else None
        except Exception:
            v = None
        _tache_cache.update(t=time.monotonic(), v=v)
    return _tache_cache["v"]


def tache_existe(cache_s: float = 15.0) -> bool:
    return tache_version(cache_s) is not None


def regler(actif: bool) -> None:
    """Active (ou désactive) le débit par appli : UNE fenêtre d'autorisation de Windows. DemarrageErreur sinon."""
    if os.name != "nt":
        raise demarrage.DemarrageErreur("réservé à Windows")
    journal = _fichier_erreur()
    try:
        os.remove(journal)
    except OSError:
        pass
    try:
        if actif:
            demarrage._executer_admin(_script_activer(demarrage._utilisateur(), journal))
        elif tache_existe(0):
            demarrage._executer_admin(_script_desactiver(journal))
    except demarrage.DemarrageErreur as exc:
        msg = str(exc)
        if "code 10" in msg:
            raise demarrage.DemarrageErreur("Windows a refusé le droit de lecture du traçage réseau") from exc
        if "code 11" in msg:
            raise demarrage.DemarrageErreur("la session de traçage réseau n'a pas démarré") from exc
        try:  # message de PowerShell (première ligne utile), noté par le script administrateur
            with open(journal, encoding="utf-8", errors="replace") as f:
                detail = next((ligne.strip() for ligne in f if ligne.strip()), "")
        except OSError:
            detail = ""
        if detail:
            raise demarrage.DemarrageErreur(f"{msg} : {detail[:300]}") from exc
        raise
    finally:
        _tache_cache["t"] = 0.0


def lancer_tache() -> bool:
    try:
        return demarrage._schtasks("/run", "/tn", TACHE).returncode == 0
    except Exception:
        return False


# --------------------------------------------------------------------------- #
#  Lecture de la session (sans droits administrateur)
# --------------------------------------------------------------------------- #
class _GUID(ctypes.Structure):
    _fields_ = [("Data1", wt.DWORD), ("Data2", wt.WORD), ("Data3", wt.WORD), ("Data4", ctypes.c_ubyte * 8)]


class _EVENT_DESCRIPTOR(ctypes.Structure):
    _fields_ = [
        ("Id", wt.USHORT),
        ("Version", ctypes.c_ubyte),
        ("Channel", ctypes.c_ubyte),
        ("Level", ctypes.c_ubyte),
        ("Opcode", ctypes.c_ubyte),
        ("Task", wt.USHORT),
        ("Keyword", ctypes.c_uint64),
    ]


class _EVENT_HEADER(ctypes.Structure):
    _fields_ = [
        ("Size", wt.USHORT),
        ("HeaderType", wt.USHORT),
        ("Flags", wt.USHORT),
        ("EventProperty", wt.USHORT),
        ("ThreadId", wt.ULONG),
        ("ProcessId", wt.ULONG),
        ("TimeStamp", ctypes.c_int64),
        ("ProviderId", _GUID),
        ("EventDescriptor", _EVENT_DESCRIPTOR),
        ("ProcessorTime", ctypes.c_uint64),
        ("ActivityId", _GUID),
    ]


class _EVENT_RECORD(ctypes.Structure):
    _fields_ = [
        ("EventHeader", _EVENT_HEADER),
        ("BufferContext", wt.ULONG),
        ("ExtendedDataCount", wt.USHORT),
        ("UserDataLength", wt.USHORT),
        ("ExtendedData", ctypes.c_void_p),
        ("UserData", ctypes.c_void_p),
        ("UserContext", ctypes.c_void_p),
    ]


class _EVENT_TRACE(ctypes.Structure):
    _fields_ = [
        ("Header", ctypes.c_ubyte * 48),
        ("InstanceId", wt.ULONG),
        ("ParentInstanceId", wt.ULONG),
        ("ParentGuid", _GUID),
        ("MofData", ctypes.c_void_p),
        ("MofLength", wt.ULONG),
        ("ClientContext", wt.ULONG),
    ]


class _TIME_ZONE_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("Bias", wt.LONG),
        ("StandardName", wt.WCHAR * 32),
        ("StandardDate", wt.WORD * 8),
        ("StandardBias", wt.LONG),
        ("DaylightName", wt.WCHAR * 32),
        ("DaylightDate", wt.WORD * 8),
        ("DaylightBias", wt.LONG),
    ]


class _TRACE_LOGFILE_HEADER(ctypes.Structure):
    _fields_ = [
        ("BufferSize", wt.ULONG),
        ("Version", wt.ULONG),
        ("ProviderVersion", wt.ULONG),
        ("NumberOfProcessors", wt.ULONG),
        ("EndTime", ctypes.c_int64),
        ("TimerResolution", wt.ULONG),
        ("MaximumFileSize", wt.ULONG),
        ("LogFileMode", wt.ULONG),
        ("BuffersWritten", wt.ULONG),
        ("LogInstanceGuid", _GUID),
        ("LoggerName", ctypes.c_void_p),
        ("LogFileName", ctypes.c_void_p),
        ("TimeZone", _TIME_ZONE_INFORMATION),
        ("BootTime", ctypes.c_int64),
        ("PerfFreq", ctypes.c_int64),
        ("StartTime", ctypes.c_int64),
        ("ReservedFlags", wt.ULONG),
        ("BuffersLost", wt.ULONG),
    ]


_RAPPEL = ctypes.WINFUNCTYPE(None, ctypes.POINTER(_EVENT_RECORD))


class _EVENT_TRACE_LOGFILEW(ctypes.Structure):
    _fields_ = [
        ("LogFileName", wt.LPWSTR),
        ("LoggerName", wt.LPWSTR),
        ("CurrentTime", ctypes.c_int64),
        ("BuffersRead", wt.ULONG),
        ("ProcessTraceMode", wt.ULONG),
        ("CurrentEvent", _EVENT_TRACE),
        ("LogfileHeader", _TRACE_LOGFILE_HEADER),
        ("BufferCallback", ctypes.c_void_p),
        ("BufferSize", wt.ULONG),
        ("Filled", wt.ULONG),
        ("EventsLost", wt.ULONG),
        ("EventRecordCallback", _RAPPEL),
        ("IsKernelTrace", wt.ULONG),
        ("Context", ctypes.c_void_p),
    ]


_MODE_LECTURE = 0x100 | 0x10000000  # PROCESS_TRACE_MODE_REAL_TIME | PROCESS_TRACE_MODE_EVENT_RECORD
_POIGNEE_INVALIDE = 0xFFFFFFFFFFFFFFFF


def _advapi():
    adv = ctypes.WinDLL("advapi32", use_last_error=True)
    adv.OpenTraceW.argtypes = [ctypes.POINTER(_EVENT_TRACE_LOGFILEW)]
    adv.OpenTraceW.restype = ctypes.c_uint64
    adv.ProcessTrace.argtypes = [ctypes.POINTER(ctypes.c_uint64), wt.ULONG, ctypes.c_void_p, ctypes.c_void_p]
    adv.ProcessTrace.restype = wt.ULONG
    adv.CloseTrace.argtypes = [ctypes.c_uint64]
    adv.CloseTrace.restype = wt.ULONG
    return adv


class Ecoute:
    """Lit la session NEXUS-reseau dans un fil à part et additionne les octets par processus."""

    def __init__(self, tache_version=tache_version, lancer_tache=lancer_tache) -> None:
        self._tache_version, self._lancer_tache = tache_version, lancer_tache
        self._lock = threading.Lock()
        self._compte: dict[int, list[int]] = {}
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self._poignee: int | None = None
        self._relance = 0.0
        self._ouverte = 0.0  # heure d'ouverture de la lecture en cours
        self.statut = "inactif"  # inactif | a_mettre_a_jour | demarrage | refuse | indisponible (lecture : voir etat())

    def etat(self) -> str:
        """inactif (pas activé) | a_mettre_a_jour (tâche d'une version plus ancienne) | demarrage | ok |
        refuse (droit retiré) | indisponible (pas Windows)."""
        if self._poignee is not None and time.monotonic() - self._ouverte > 1.5:
            return "ok"  # lecture ouverte et pas refermée aussitôt (session absente : ProcessTrace rend la main tout de suite)
        return self.statut

    # -- pilotage --
    def _tache_ok(self, cache_s: float = 15.0) -> bool:
        """La tâche existe et est à jour ; sinon le statut dit pourquoi (une tâche ancienne n'est jamais lancée)."""
        v = self._tache_version(cache_s)
        if v is None or v < TACHE_VERSION:
            self.statut = "inactif" if v is None else "a_mettre_a_jour"
            return False
        return True

    def demarrer(self) -> None:
        if os.name != "nt":
            self.statut = "indisponible"
            return
        if not self._tache_ok():
            return
        if self._thread is None or not self._thread.is_alive():
            self._stop.clear()
            if self.statut != "refuse":
                self.statut = "demarrage"
            self._thread = threading.Thread(target=self._boucle, daemon=True, name="etw-reseau")
            self._thread.start()

    def arreter(self) -> None:
        self._stop.set()
        p = self._poignee
        if p is not None:
            try:
                _advapi().CloseTrace(p)  # ProcessTrace rend la main
            except OSError:
                pass

    def releve(self) -> dict[int, list[int]]:
        """Octets [reçus, envoyés] par pid depuis le relevé précédent."""
        with self._lock:
            c, self._compte = self._compte, {}
        return c

    # -- lecture --
    def _noter(self, rec) -> None:
        try:
            e = rec.contents
            r = lire_evenement(e.EventHeader.EventDescriptor.Id, ctypes.string_at(e.UserData, min(e.UserDataLength, 24)) if e.UserData else b"")
        except Exception:
            return
        if r is None:
            return
        pid, octets, recu = r
        with self._lock:
            c = self._compte.get(pid)
            if c is None:
                c = self._compte[pid] = [0, 0]
            c[0 if recu else 1] += octets

    def _boucle(self) -> None:
        adv = _advapi()
        rappel = _RAPPEL(self._noter)  # gardé en vie pendant la lecture
        while not self._stop.is_set():
            lf = _EVENT_TRACE_LOGFILEW()
            lf.LoggerName = NOM_SESSION
            lf.ProcessTraceMode = _MODE_LECTURE
            lf.EventRecordCallback = rappel
            h = adv.OpenTraceW(ctypes.byref(lf))
            if h == _POIGNEE_INVALIDE:
                code = ctypes.get_last_error()
            else:
                self._ouverte = time.monotonic()
                self._poignee = h
                poignee = ctypes.c_uint64(h)
                code = adv.ProcessTrace(ctypes.byref(poignee), 1, None, None)  # bloque tant que la session tourne
                self._poignee = None
                adv.CloseTrace(h)
            if self._stop.is_set():
                break
            if code == ERREUR_ACCES:
                self.statut = "refuse"  # droit de lecture retiré : il faut réactiver
                self._stop.wait(30)
                continue
            # session absente (redémarrage du PC…) ou arrêtée : la tâche planifiée la relance, sans fenêtre
            self.statut = "demarrage"
            if not self._tache_ok(0):
                break
            if time.monotonic() - self._relance > RELANCE_S:
                self._relance = time.monotonic()
                self._lancer_tache()
            self._stop.wait(2)
        self._poignee = None
