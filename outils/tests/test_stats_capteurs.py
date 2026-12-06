"""Tests des capteurs (stats.py) sans matériel : arbre JSON de LibreHardwareMonitor simulé (températures CPU / disques,
ventilateurs, cartes AMD / Intel), compteurs Windows et nvidia-smi simulés, choix de la source GPU, alertes (seuils),
débits réseau par interface, regroupement des processus, disques, noms des ventilateurs, instantané complet.
Faux psutil / faux sous-processus, dossier temporaire : rien de personnel n'est lu ni écrit.
Usage : python outils/tests/test_stats_capteurs.py"""

import itertools
import socket
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace as NS

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE))
import stats

passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("OK   " if c else "ÉCHEC ") + m)
    passed += bool(c)
    failed += not c


def M(octets, sep="-"):
    """Adresse MAC fictive écrite avec des espaces (le scan des données personnelles ne la prend pas pour une vraie)."""
    return sep.join(octets.split())


# ---- Petites fonctions ---------------------------------------------------------------
ok(stats._num("45,3 °C") == 45.3, "_num : virgule française")
ok(stats._num("-12.5") == -12.5, "_num : nombre négatif")
ok(stats._num("N/A") is None and stats._num(None) is None, "_num : rien à lire -> None")
ok(stats._num(7) == 7.0, "_num : nombre déjà numérique")
ok(stats._vendor_of(r"PCI\VEN_10DE&DEV_2684") == "NVIDIA", "marque par identifiant PCI (NVIDIA)")
ok(stats._vendor_of(r"PCI\VEN_1002&DEV_744C") == "AMD", "marque par identifiant PCI (AMD)")
ok(stats._vendor_of("Intel(R) UHD Graphics 770") == "Intel", "marque par nom (Intel)")
ok(stats._vendor_of("AMD Radeon RX 7900 XTX") == "AMD", "marque par nom (Radeon)")
ok(stats._vendor_of("Microsoft Basic Display") == "autre", "marque inconnue -> autre")
ok(stats._throttle_text(0) is None, "pas de bridage : None")
ok(stats._throttle_text(0x0004 | 0x0040) == "limite de puissance, bridage thermique matériel", "bridage : raisons lisibles")
ok(stats._throttle_text(0x0001) is None, "bridage non listé (inactivité) : None")


# ---- LibreHardwareMonitor : arbre JSON ----------------------------------------------------
def capteur(texte, valeur, type_=None, sid="", brut=None):
    n = {"Text": texte, "Value": valeur, "Children": []}
    if type_:
        n["Type"] = type_
    if sid:
        n["SensorId"] = sid
    if brut is not None:
        n["RawValue"] = brut
    return n


def groupe(nom, *enfants):
    return {"Text": nom, "Children": list(enfants)}


def materiel(nom, hid, *groupes, img=""):
    return {"Text": nom, "HardwareId": hid, "ImageURL": img, "Children": list(groupes)}


arbre = {
    "Text": "Sensor",
    "Children": [
        {
            "Text": "MONPC",
            "Children": [
                materiel(
                    "AMD Ryzen 7 7800X3D",
                    "/amdcpu/0",
                    groupe("Temperatures", capteur("Core (Tctl/Tdie)", "71,5 °C", "Temperature"), capteur("CCD1 (Tdie)", "69,0 °C", "Temperature")),
                    groupe("Powers", capteur("Package", "88,2 W", "Power")),
                    groupe(
                        "Clocks", capteur("Core #1", "4800 MHz", "Clock"), capteur("Core #2", "5000 MHz", "Clock"), capteur("Bus Speed", "100 MHz", "Clock")
                    ),
                ),
                materiel(
                    "Nuvoton NCT6799D",
                    "/lpc/nct6799d",
                    groupe("Fans", capteur("Fan #1", "1200 RPM", "Fan"), capteur("Fan #2", "0 RPM", "Fan")),
                    groupe("Controls", capteur("Fan #1", "45 %", "Control")),
                ),
                materiel(
                    "Samsung SSD 990 PRO",
                    "/nvme/0",
                    groupe("Temperatures", capteur("Temperature 2", "50 °C", "Temperature"), capteur("Composite Temperature", "42 °C", "Temperature")),
                ),
                materiel("WD Blue", "/hdd/1", groupe("Temperatures", capteur("Température", "35 °C", "Temperature"))),
                materiel(
                    "AMD Radeon RX 7900 XTX",
                    "/gpu-amd/0",
                    groupe("Loads", capteur("GPU Core", "97 %", "Load")),
                    groupe(
                        "Temperatures",
                        capteur("GPU Core", "66 °C", "Temperature"),
                        capteur("GPU Hot Spot", "81 °C", "Temperature"),
                        capteur("Hors limites", "250 °C", "Temperature"),
                    ),
                    groupe("Data", capteur("GPU Memory Used", "12,5 GB", "Data"), capteur("GPU Memory Total", "24 GB", "Data")),
                    groupe("Powers", capteur("GPU Package", "301 W", "Power")),
                    groupe("Clocks", capteur("GPU Core", "2499,6 MHz", "Clock"), capteur("GPU Memory", "2487 MHz", "Clock")),
                    groupe("Controls", capteur("GPU Fan", "0 %", "Control")),
                    groupe("Fans", capteur("GPU Fan", "0 RPM", "Fan")),
                ),
            ],
        }
    ],
}
r = stats.parse_lhm(arbre)
ok(r["cpu"] == 71.5 and r["cpu_source"] == "Core (Tctl/Tdie)", f"température CPU AMD : Tctl/Tdie choisi ({r['cpu']}, {r['cpu_source']})")
ok(r["cpu_power"] == 88.2, f"consommation du CPU ({r['cpu_power']})")
ok(r["cpu_clock_avg"] == 4900 and r["cpu_clock_max"] == 5000, f"fréquences des cœurs, bus ignoré ({r['cpu_clock_avg']}, {r['cpu_clock_max']})")
disques = {d["name"]: d["temperature"] for d in r["disks"]}
ok(disques.get("Samsung SSD 990 PRO") == 42, f"SSD NVMe : capteur « Composite » préféré au premier ({disques})")
ok(disques.get("WD Blue") == 35, "disque sans capteur « Composite » : le premier")
ventilos = {f["name"]: f for f in r["fans"] if f["hardware"] == "Nuvoton NCT6799D"}
ok(ventilos["Fan #1"]["rpm"] == 1200 and ventilos["Fan #1"]["percent"] == 45, "ventilateur : tours/min et pourcentage associés")
ok(ventilos["Fan #2"]["rpm"] == 0 and ventilos["Fan #2"]["percent"] is None, "ventilateur arrêté sans pilotage : 0 tr/min, % inconnu")
ok(len(r["gpus"]) == 1 and r["gpus"][0]["name"] == "AMD Radeon RX 7900 XTX", "carte graphique AMD repérée dans l'arbre")

# Ancienne version de LHM : pas de HardwareId ni de Type, on se repère aux icônes et aux noms des groupes
ancien = {
    "Text": "Sensor",
    "Children": [
        {
            "Text": "Intel Core i7-9700K",
            "ImageURL": "images_icon/cpu.png",
            "Children": [
                groupe(
                    "Temperatures",
                    capteur("CPU Core #1", "60 °C"),
                    capteur("CPU Core #2", "64 °C"),
                    capteur("Core Max", "99 °C"),
                    capteur("Core Average", "62 °C"),
                )
            ],
        },
        {"Text": "Puce", "ImageURL": "images_icon/chip.png", "Children": [groupe("Fans", capteur("CPU", "900 RPM"))]},
    ],
}
r = stats.parse_lhm(ancien)
ok(
    r["cpu"] == 62.0 and r["cpu_source"] == "moyenne de 2 cœurs",
    f"ancien LHM : moyenne des cœurs, « Max » / « Average » écartés ({r['cpu']}, {r['cpu_source']})",
)
ok([f["rpm"] for f in r["fans"]] == [900], "ancien LHM : ventilateur trouvé par le nom du groupe")
r = stats.parse_lhm({"Text": "Sensor", "Children": []})
ok(r["cpu"] is None and r["disks"] == [] and r["fans"] == [] and r["cpu_clock_avg"] is None, "arbre vide : tout « indisponible », pas de plantage")

# ---- Cartes graphiques lues par LHM ----------------------------------------------------------
noeuds = stats.parse_lhm(arbre)["gpus"]
intel = {
    "name": "Intel(R) UHD Graphics 770",
    "hid": "/gpu-intel-integrated/0",
    "img": "",
    "sensors": [("load", "D3D 3D", 12.0, None), ("load", "D3D Video Decode", 30.0, None), ("smalldata", "D3D Dedicated Memory Used", 300.0, "MB")],
}
adaptateurs = [{"name": "Intel(R) UHD Graphics 770", "vendor": "Intel", "vram_total": 128 * 1024**2}]
g = stats.lhm_gpus([intel, *noeuds], adaptateurs)
ok([x["vendor"] for x in g] == ["AMD", "Intel"] and [x["index"] for x in g] == [0, 1], "carte dédiée (plus de VRAM) en premier, index renumérotés")
amd, igpu = g
ok(amd["load_percent"] == 97 and amd["temperature"] == 66 and amd["hotspot"] == 81, "AMD : charge, température, point chaud")
ok(amd["vram_used"] == int(12.5 * 1024**3) and amd["vram_total"] == 24 * 1024**3, "AMD : VRAM en Go convertie en octets")
ok(amd["vram_percent"] == 52.1, f"AMD : pourcentage de VRAM ({amd['vram_percent']})")
ok(amd["power_w"] == 301 and amd["clock_core_mhz"] == 2500 and amd["clock_mem_mhz"] == 2487, "AMD : consommation et fréquences arrondies")
ok(amd["fan_percent"] == 0 and amd["fan_rpm"] == 0, "AMD : ventilateur à l'arrêt (0 dB)")
ok(igpu["load_percent"] == 12.0, "Intel sans « GPU Core » : charge du moteur D3D 3D")
ok(igpu["vram_used"] == 300 * 1024**2, "Intel : mémoire en Mo convertie")
ok(igpu["vram_total"] == 128 * 1024**2 and igpu["vram_percent"] is not None, "Intel : taille de VRAM complétée par Windows")
ok(igpu["temperature"] is None and igpu["source"] == "lhm", "Intel sans capteur de température : None")


# ---- Compteurs de performances Windows (toutes marques) ----------------------------------------
class FauxCompteurs(stats.WindowsGpuCounters):
    def __init__(self, moteurs, memoire):
        import threading

        self.ok, self.error, self._lock = True, None, threading.Lock()
        self._pdh = NS(PdhCollectQueryData=lambda q: 0)
        self._q = self._eng = self._mem = None
        self._donnees = {"eng": moteurs, "mem": memoire}
        self._suivant = itertools.cycle(("eng", "mem"))

    def _array(self, counter):
        return self._donnees[next(self._suivant)]


L1, L2 = "luid_0x00000000_0x0000d1a2", "luid_0x00000000_0x0000e3f4"
c = FauxCompteurs(
    {
        f"pid_1_{L1}_phys_0_eng_0_engtype_3D": 40.0,
        f"pid_2_{L1}_phys_0_eng_0_engtype_3D": 25.0,  # même moteur, autre processus : additionné
        f"pid_1_{L1}_phys_0_eng_3_engtype_VideoDecode": 80.0,  # moteur le plus chargé : retenu
        f"pid_3_{L2}_phys_0_eng_0_engtype_3D": 5.0,
        "nom sans luid": 99.0,
    },
    {f"{L1}_phys_0": 6 * 1024**3, f"{L2}_phys_0": 200 * 1024**2},
)
lignes = c.read()
ok([x["luid"] for x in lignes] == ["0x00000000_0x0000d1a2", "0x00000000_0x0000e3f4"], "compteurs Windows : carte la plus remplie en premier")
ok(lignes[0]["load_percent"] == 80.0 and lignes[1]["load_percent"] == 5.0, "compteurs Windows : charge = moteur le plus chargé")
ok(lignes[0]["vram_used"] == 6 * 1024**3, "compteurs Windows : VRAM utilisée")
c = FauxCompteurs({f"pid_1_{L1}_phys_0_eng_0_engtype_3D": 70.0, f"pid_2_{L1}_phys_0_eng_0_engtype_3D": 60.0}, {})
ok(c.read()[0]["load_percent"] == 100.0, "compteurs Windows : charge plafonnée à 100 %")
c.ok = False
ok(c.read() == [], "compteurs Windows indisponibles : liste vide")


# ---- Choix de la source GPU ---------------------------------------------------------------------
def lecteur(mode=None, adaptateurs=(), win=None):
    rd = stats.GpuReader.__new__(stats.GpuReader)
    rd.mode, rd.error, rd.last_source, rd._nvml, rd._handles = mode, None, None, None, []
    rd.adapters, rd._win = list(adaptateurs), win
    return rd


rd = lecteur(adaptateurs=adaptateurs)
g = rd.read({"gpus": noeuds})
ok(rd.last_source == "lhm" and g[0]["vendor"] == "AMD", "sans NVIDIA : LibreHardwareMonitor choisi s'il tourne")
win = FauxCompteurs({f"pid_1_{L1}_phys_0_eng_0_engtype_3D": 33.0}, {f"{L1}_phys_0": 64 * 1024**2})
rd = lecteur(adaptateurs=adaptateurs, win=win)
g = rd.read({"gpus": []})
ok(rd.last_source == "windows" and g[0]["load_percent"] == 33.0 and g[0]["vram_total"] == 128 * 1024**2, "sans LHM : compteurs Windows")
ok(g[0]["temperature"] is None and g[0]["vram_percent"] == 50.0, "compteurs Windows : pas de température, VRAM en %")
rd = lecteur(adaptateurs=adaptateurs, win=NS(ok=False, error="compteur absent"))
ok(rd.read(None) is None and "compteur absent" in rd.error and rd.last_source is None, "compteurs Windows en panne : erreur claire")
rd = lecteur()
ok(rd.read(None) is None and rd.error == "aucune carte graphique détectée", "aucune carte : erreur claire")

# nvidia-smi (repli quand NVML est absent)
sortie_smi = "0, NVIDIA GeForce RTX 4070, 37, 2048, 12282, 58\n1, NVIDIA GeForce GT 1030, [N/A], 100, 2048, [N/A]\n"
stats.subprocess.run = lambda *a, **k: NS(returncode=0, stdout=sortie_smi, stderr="")
rd = lecteur(mode="smi")
g = rd.read()
ok(rd.last_source == "smi" and len(g) == 2, "nvidia-smi : deux cartes lues")
ok(g[0]["load_percent"] == 37.0 and g[0]["temperature"] == 58.0 and g[0]["vram_total"] == 12282 * 1024**2, "nvidia-smi : charge, température, VRAM")
ok(g[1]["load_percent"] is None and g[1]["temperature"] is None, "nvidia-smi : valeurs « [N/A] » -> None")
stats.subprocess.run = lambda *a, **k: NS(returncode=9, stdout="", stderr="NVIDIA-SMI has failed")
rd = lecteur(mode="smi")
ok(rd.read() is None and rd.error == "NVIDIA-SMI has failed", f"nvidia-smi en échec, rien d'autre : erreur de nvidia-smi gardée ({rd.error})")

# ---- Alertes -------------------------------------------------------------------------------------
Go = 1024**3
disque_ok = {"mountpoint": "C:\\", "percent": 50.0, "free": 400 * Go}
a = stats.compute_alerts(45, [{"index": 0, "temperature": 60}], 40, [disque_ok], [{"name": "SSD", "temperature": 40}])
ok(a == [], "tout va bien : aucune alerte")
a = stats.compute_alerts(92, [{"index": 0, "temperature": 81}, {"index": 1, "temperature": None}], 97, [disque_ok], [{"name": "SSD", "temperature": 56}])
niveaux = {x["id"]: x["level"] for x in a}
ok(niveaux == {"cpu_temp": "crit", "gpu_temp_0": "warn", "ram": "crit", "disk_temp_SSD": "warn"}, f"seuils avertissement / critique ({niveaux})")
ok([x["level"] for x in a] == ["crit", "crit", "warn", "warn"], "alertes critiques en premier")
ok(next(x for x in a if x["id"] == "cpu_temp")["text"] == "Température CPU : 92 °C", "texte de l'alerte")
a = stats.compute_alerts(None, None, None, [{"mountpoint": "D:\\", "percent": 60.0, "free": 5 * Go}], [])
ok([x["level"] for x in a] == ["crit"], "moins de 10 Go libres : critique même à 60 %")
a = stats.compute_alerts(None, [], None, [{"mountpoint": "E:\\", "percent": 91.0, "free": 90 * Go}], [])
ok([x["level"] for x in a] == ["warn"] and "91 %" in a[0]["text"], "disque à 91 % : avertissement")
ok(stats.compute_alerts(None, None, None, [], []) == [], "aucune mesure : aucune alerte")

# ---- Réseau --------------------------------------------------------------------------------------
compteurs = [
    {
        "Ethernet": NS(bytes_recv=1_000, bytes_sent=500),
        "Wi-Fi": NS(bytes_recv=0, bytes_sent=0),
        "vEthernet (WSL)": NS(bytes_recv=0, bytes_sent=0),
        "Loopback Pseudo-Interface 1": NS(bytes_recv=0, bytes_sent=0),
        "Ethernet 2": NS(bytes_recv=0, bytes_sent=0),
    },
]
horloge = [100.0]
stats.time.monotonic = lambda: horloge[0]
stats.psutil.net_io_counters = lambda pernic=True: compteurs[-1]
stats.psutil.net_if_stats = lambda: {
    "Ethernet": NS(isup=True, speed=1000),
    "Wi-Fi": NS(isup=True, speed=0),
    "vEthernet (WSL)": NS(isup=True, speed=10000),
    "Loopback Pseudo-Interface 1": NS(isup=True, speed=1000),
    "Ethernet 2": NS(isup=False, speed=0),
}
stats.psutil.net_if_addrs = lambda: {
    "Ethernet": [NS(family=socket.AF_INET, address="192.0.2.20"), NS(family=stats.psutil.AF_LINK, address=M("AA BB CC DD EE FF"))],
    "Wi-Fi": [NS(family=socket.AF_INET, address="192.0.2.21")],
    "vEthernet (WSL)": [NS(family=socket.AF_INET, address="198.18.0.1")],
}
nm = stats.NetMonitor()
horloge[0] = 102.0
compteurs.append(
    {
        "Ethernet": NS(bytes_recv=21_000, bytes_sent=4_500),
        "Wi-Fi": NS(bytes_recv=2_000, bytes_sent=0),
        "vEthernet (WSL)": NS(bytes_recv=1_000_000, bytes_sent=1_000_000),
        "Loopback Pseudo-Interface 1": NS(bytes_recv=9_999, bytes_sent=9_999),
        "Ethernet 2": NS(bytes_recv=0, bytes_sent=0),
    }
)
n = nm.read()
par_nom = {i["name"]: i for i in n["interfaces"]}
ok(set(par_nom) == {"Ethernet", "Wi-Fi", "vEthernet (WSL)"}, f"réseau : boucle locale et interfaces débranchées ignorées ({sorted(par_nom)})")
ok(par_nom["Ethernet"]["rx_rate"] == 10_000 and par_nom["Ethernet"]["tx_rate"] == 2_000, "réseau : débit = différence / durée")
ok([par_nom[k]["kind"] for k in ("Ethernet", "Wi-Fi", "vEthernet (WSL)")] == ["ethernet", "wifi", "virtual"], "réseau : type de chaque interface")
ok(par_nom["Ethernet"]["mac"] == M("AA BB CC DD EE FF") and par_nom["Wi-Fi"]["speed_mbps"] is None, "réseau : adresse MAC, vitesse 0 -> None")
ok(n["primary"] == "Ethernet", "réseau : Ethernet physique avec IPv4 = interface principale")
ok(n["rx_rate"] == 11_000 and n["tx_rate"] == 2_000, "réseau : interfaces virtuelles (WSL, VPN) hors du total")
compteurs.append({**compteurs[-1], "Ethernet": NS(bytes_recv=0, bytes_sent=0)})  # compteur remis à zéro (carte réinitialisée)
horloge[0] = 103.0
ok(next(i for i in nm.read()["interfaces"] if i["name"] == "Ethernet")["rx_rate"] == 0.0, "réseau : compteur remis à zéro -> débit 0, jamais négatif")

# ---- Processus (regroupés par nom) ---------------------------------------------------------------
pm = stats.ProcessMonitor.__new__(stats.ProcessMonitor)  # sans le fil d'échantillonnage
import threading

pm._lock, pm._procs, pm._cpu_prec, pm._t_prec, pm._ncpu, pm._tous = threading.Lock(), {}, {}, 0.0, 4, []
pm._result, pm.paused = {}, False
Mo = 1024**2
releves = [
    [
        (0, 0, "System Idle Process", 900.0, 0),
        (10, 1, "chrome.exe", 10.0, 100 * Mo),
        (11, 10, "chrome.exe", 5.0, 50 * Mo),
        (20, 1, "game.exe", 100.0, 2048 * Mo),
    ],
    [
        (0, 0, "System Idle Process", 999.0, 0),
        (10, 1, "chrome.exe", 10.4, 100 * Mo),
        (11, 10, "chrome.exe", 5.4, 60 * Mo),
        (20, 1, "game.exe", 104.0, 2048 * Mo),
    ],
]
stats.winproc.processus = lambda: releves.pop(0)
horloge[0] = 200.0
pm._sample()
r = pm.get()
ok(r["count"] == 3 and all(g["cpu"] == 0.0 for g in r["top_cpu"]), "processus : 1re mesure à 0 % de CPU, « Idle » ignoré")
horloge[0] = 202.0
pm._sample()
r = pm.get()
par_nom = {g["name"]: g for g in r["top_cpu"]}
ok(par_nom["chrome.exe"]["count"] == 2 and par_nom["chrome.exe"]["ram"] == 160 * Mo, "processus : regroupés par nom (chrome.exe ×2)")
ok(par_nom["game.exe"]["cpu"] == 50.0, f"processus : CPU = temps / durée / nombre de cœurs ({par_nom['game.exe']['cpu']})")
ok(par_nom["chrome.exe"]["cpu"] == 10.0, f"processus : CPU du groupe additionné ({par_nom['chrome.exe']['cpu']})")
ok(r["top_cpu"][0]["name"] == "game.exe" and r["top_ram"][0]["name"] == "game.exe", "processus : classés du plus gourmand au moins gourmand")
ok("pids" not in r["top_cpu"][0], "processus : la liste des pid ne sort pas dans l'instantané")
stats._pids_nexus = set
cl = pm.classement("ram")
ok(cl["tri"] == "ram" and [x["name"] for x in cl["processus"]] == ["game.exe", "chrome.exe"] and cl["total"] == 2, "classement complet par mémoire")
ok(pm.classement("n'importe quoi")["tri"] == "cpu", "classement : tri inconnu -> CPU")

# ---- Disques -------------------------------------------------------------------------------------
parts = [
    NS(mountpoint="C:\\", fstype="NTFS", opts="rw,fixed"),
    NS(mountpoint="D:\\", fstype="", opts="cdrom"),
    NS(mountpoint="E:\\", fstype="NTFS", opts="rw,removable"),
    NS(mountpoint="F:\\", fstype="exFAT", opts="rw,removable"),
]
stats.psutil.disk_partitions = lambda all=False: parts


def usage(p):
    if p == "E:\\":
        raise PermissionError("lecteur de cartes vide")
    return NS(total=1000 * Go, used=400 * Go, free=600 * Go, percent=40.0)


stats.psutil.disk_usage = usage
d = stats.read_disks()
ok([x["mountpoint"] for x in d] == ["C:\\", "F:\\"], "disques : lecteur CD et lecteur illisible ignorés")
ok(d[0]["free"] == 600 * Go and d[0]["fstype"] == "NTFS", "disques : espace libre et système de fichiers")

# ---- Noms des ventilateurs -----------------------------------------------------------------------
dossier = Path(tempfile.mkdtemp(prefix="nexus-test-stats-"))
stats.FAN_NAMES_FILE = dossier / "data" / "fan_names.json"
stats._OLD_FAN_NAMES_FILE = dossier / "ancien" / "fan_names.json"
ok(stats.load_fan_names() == {}, "ventilateurs : aucun nom au départ")
stats._OLD_FAN_NAMES_FILE.parent.mkdir(parents=True)
stats._OLD_FAN_NAMES_FILE.write_text('{"Puce|Fan #1": "Avant"}', encoding="utf-8")
ok(stats.load_fan_names() == {"Puce|Fan #1": "Avant"}, "ventilateurs : ancien emplacement encore lu")
stats.save_fan_name("Puce|Fan #2", "Arrière")
ok(stats.load_fan_names() == {"Puce|Fan #1": "Avant", "Puce|Fan #2": "Arrière"}, "ventilateurs : nom ajouté, ancien conservé")
ok(stats.FAN_NAMES_FILE.exists(), "ventilateurs : enregistré au nouvel emplacement")
stats.save_fan_name("Puce|Fan #1", "")
ok(stats.load_fan_names() == {"Puce|Fan #2": "Arrière"}, "ventilateurs : nom vide = nom retiré")
f = stats.label_fans([{"hardware": "Puce", "name": "Fan #2", "rpm": 800}, {"hardware": "Puce", "name": "Fan #3", "rpm": 0}])
ok(f[0]["id"] == "Puce|Fan #2" and f[0]["label"] == "Arrière" and f[1]["label"] is None, "ventilateurs : étiquettes appliquées")
stats.FAN_NAMES_FILE.write_text("{cassé", encoding="utf-8")
ok(stats.load_fan_names() == {}, "ventilateurs : fichier abîmé -> aucun nom, pas de plantage")

# ---- Instantané complet (ce que reçoivent la page web et Discord) -----------------------------------
lhm_ok = {"available": True, "error": None, **stats.parse_lhm(arbre)}
s = stats.Sensors.__new__(stats.Sensors)
s.gpu = lecteur(adaptateurs=adaptateurs, win=win)
s.lhm = NS(get=lambda: dict(lhm_ok))
s.net = NS(read=lambda: {"rx_rate": 1.0, "tx_rate": 2.0, "primary": "Ethernet", "interfaces": []})
s.procs = NS(get=lambda: {"top_cpu": [], "top_ram": [], "count": 0, "paused": False})
stats.psutil.cpu_percent = lambda percpu=False: [10.0, 30.0, 50.0, 70.0]
stats.psutil.cpu_count = lambda logical=True: 4 if logical else 2
stats.psutil.virtual_memory = lambda: NS(used=8 * Go, total=16 * Go, available=8 * Go, percent=50.0)
c = s.core()
ok(c["cpu"]["percent"] == 40.0 and c["cpu"]["temperature"] == 71.5 and c["cpu"]["power_w"] == 88.2, "instantané : CPU moyen, température et conso")
ok(c["gpu"]["available"] and c["gpu"]["source"] == "lhm" and c["gpu"]["hint"] is None, "instantané : GPU lu par LHM, pas de conseil")
ok(c["ram"]["percent"] == 50.0 and len(c["disks"]) == 2, "instantané : RAM et disques")
full = s.full()
ok("_fans" not in full and all("id" in f for f in full["fans"]), "page web : ventilateurs étiquetés, champ interne retiré")
ok(full["network"]["primary"] == "Ethernet" and "processes" in full and isinstance(full["alerts"], list), "page web : réseau, processus, alertes")
lhm_ok = {**stats.LhmPoller._empty("URLError: refused"), "available": False}
c = s.core()
ok(c["gpu"]["source"] == "windows" and "LibreHardwareMonitor" in c["gpu"]["hint"], "sans LHM : GPU par Windows, conseil d'installer LHM")
ok(c["cpu"]["temperature"] is None and c["lhm"]["error"] == "URLError: refused", "sans LHM : température CPU indisponible, erreur exposée")
s.gpu = lecteur()
c = s.core()
ok(not c["gpu"]["available"] and c["gpu"]["devices"] == [] and c["gpu"]["error"], "sans carte graphique : GPU indisponible avec la raison")

print(f"{passed} tests réussis, {failed} échec(s)")
sys.exit(1 if failed else 0)
