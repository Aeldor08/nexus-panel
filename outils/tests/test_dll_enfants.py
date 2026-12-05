"""Programmes lancés par NEXUS : sans le dossier de DLL de NEXUS (dll_enfants.py).

Simule NEXUS.exe : SetDllDirectoryW(dossier) comme le chargeur de PyInstaller, puis vérifie qu'un programme lancé
hérite de ce dossier sans dll_enfants (la cause de la mise à jour 1.17.0 → 1.17.1 ratée) et plus avec.
Usage : python outils/tests/test_dll_enfants.py [dossier de NEXUS]
"""

from __future__ import annotations

import ctypes
import os
import subprocess
import sys
import tempfile
from pathlib import Path

BASE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))

passed = failed = 0


def ok(cond: bool, msg: str) -> None:
    global passed, failed
    if cond:
        passed += 1
        print(f"  OK    {msg}")
    else:
        failed += 1
        print(f"  ÉCHEC {msg}")


if os.name != "nt":
    print("Windows seulement : rien à tester ici.")
    sys.exit(0)

import dll_enfants

k32 = ctypes.WinDLL("kernel32", use_last_error=True)
k32.SetDllDirectoryW.argtypes = [ctypes.c_wchar_p]
k32.GetDllDirectoryW.argtypes = [ctypes.c_uint32, ctypes.c_wchar_p]


def dossier_dll() -> str:
    buf = ctypes.create_unicode_buffer(1024)
    n = k32.GetDllDirectoryW(1024, buf)
    return buf.value if n else ""


LIRE = (
    "import ctypes, os; k = ctypes.WinDLL('kernel32'); k.GetDllDirectoryW.argtypes = [ctypes.c_uint32, ctypes.c_wchar_p]; "
    "b = ctypes.create_unicode_buffer(1024); k.GetDllDirectoryW(1024, b); print(b.value + '|' + os.environ.get('PATH', ''))"
)


def enfant() -> tuple[str, str]:
    sortie = subprocess.run([sys.executable, "-c", LIRE], capture_output=True, text=True, timeout=30).stdout.strip()
    dll, _, path = sortie.partition("|")
    return dll, path


faux = tempfile.mkdtemp(prefix="nexus-internal-")
ok(not dll_enfants.installer(""), "hors de l'exe : rien n'est changé")
ok(dll_enfants.dossier_nexus() == "", "sources : pas de dossier _internal")

k32.SetDllDirectoryW(faux)  # comme le chargeur de PyInstaller
os.environ["PATH"] = faux + os.pathsep + os.environ.get("PATH", "")
dll, path = enfant()
ok(dll == faux, f"sans correctif : le programme lancé hérite du dossier de DLL de NEXUS ({dll or 'aucun'})")

ok(dll_enfants.installer(faux), "correctif installé")
ok(dll_enfants.installer(faux), "deuxième appel sans effet")
dll, path = enfant()
ok(dll == "", f"subprocess : plus de dossier de DLL hérité ({dll or 'aucun'})")
ok(os.path.normcase(faux) not in [os.path.normcase(p) for p in path.split(os.pathsep)], "PATH transmis sans le dossier de NEXUS")
ok(dossier_dll() == faux, "NEXUS garde son dossier de DLL après le lancement")
ok(getattr(os.startfile, "_nexus_sans_dll", False), "os.startfile (navigateur, liens, Spotify) enveloppé aussi")
try:
    os.startfile(str(Path(faux) / "nexiste-pas.xyz"))
except OSError:
    pass
ok(dossier_dll() == faux, "après une erreur de lancement : dossier de NEXUS rétabli")

(Path(faux) / "VCRUNTIME140.dll.verrouille-20261205-015047").write_bytes(b"x")
(Path(faux) / "VCRUNTIME140.dll").write_bytes(b"x")
ok(dll_enfants.nettoyer(faux) == 1 and (Path(faux) / "VCRUNTIME140.dll").exists(), "DLL mises de côté par la mise à jour effacées, les autres gardées")

# mise à jour : une DLL gardée ouverte par un autre programme est mise de côté au lieu de bloquer l'installeur
import re
import shutil
import time

ps1 = (BASE / "outils" / "appliquer_maj.ps1").read_text(encoding="utf-8-sig")
m = re.search(r"function Move-Verrouilles\(.*?\n}\r?\n", ps1, re.S)
ok(bool(m), "appliquer_maj.ps1 : Move-Verrouilles présent")
ok('Move-Verrouilles (Join-Path $j.app_dir "_internal")' in ps1, "appelé avant l'installeur")
source_dll = next((p for p in (Path(sys.base_prefix) / "vcruntime140_1.dll", Path(sys.base_prefix) / "vcruntime140.dll") if p.exists()), None)
if m and source_dll:
    interne = Path(tempfile.mkdtemp(prefix="nexus-app-")) / "_internal"
    (interne / "sous").mkdir(parents=True)
    dll = interne / "sous" / "BLOQUEE.dll"
    shutil.copy(source_dll, dll)
    (interne / "libre.txt").write_text("x", encoding="utf-8")
    autre = subprocess.Popen(
        [sys.executable, "-c", f"import ctypes, time; ctypes.WinDLL(r'{dll}'); print('ok', flush=True); time.sleep(60)"], stdout=subprocess.PIPE, text=True
    )
    try:
        ok(autre.stdout.readline().strip() == "ok", "un autre programme garde la DLL ouverte")
        script = "function Write-Log([string]$Message) { }\n" + m.group(0) + f"\nMove-Verrouilles '{interne}'\n"
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], capture_output=True, timeout=60)
        mises = list((interne / "sous").glob("BLOQUEE.dll.verrouille-*"))
        ok(len(mises) == 1 and not dll.exists(), f"DLL ouverte mise de côté ({[p.name for p in mises]})")
        dll.write_bytes(b"nouvelle")
        ok(dll.read_bytes() == b"nouvelle", "la nouvelle version peut s'installer à sa place")
        ok((interne / "libre.txt").exists(), "fichiers libres laissés en place (l'installeur les remplace)")
    finally:
        autre.kill()
        autre.wait()
    time.sleep(0.5)
    ok(dll_enfants.nettoyer(str(interne)) == 1, "au démarrage suivant : DLL mise de côté effacée")
else:
    print("  (DLL de test introuvable : vérification de Move-Verrouilles sautée)")

src = (BASE / "nexus_launcher.py").read_text(encoding="utf-8")
ok("dll_enfants.installer()" in src, "installé au démarrage de NEXUS.exe (nexus_launcher.main)")

k32.SetDllDirectoryW(None)
print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
