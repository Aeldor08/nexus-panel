param(
    [Parameter(Mandatory = $true)]
    [string]$Job
)

# Helper de mise à jour native de NEXUS.
# Lancé par maj_natif.py avec un fichier de travail JSON. Il attend la fin de
# NEXUS, lance l'installeur Inno en silence, relance l'application et vérifie
# qu'elle écrit bien maj/demarrage_ok.json. En cas d'échec, il remet la
# sauvegarde de l'installation précédente et relance l'ancienne version.
#
# Aucun chemin n'est interprété par un shell : tout vient du JSON, et les
# appels à Start-Process / Copy-Item utilisent des chemins littéraux.

$ErrorActionPreference = "Stop"
$j = Get-Content -LiteralPath $Job -Raw -Encoding UTF8 | ConvertFrom-Json

function Write-Log([string]$Message) {
    try {
        $ligne = "{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
        Add-Content -LiteralPath $j.log -Value $ligne -Encoding UTF8
    } catch {
        # Le journal ne doit jamais empêcher la mise à jour.
    }
}

function Write-JsonFile([string]$Chemin, $Donnees) {
    $json = $Donnees | ConvertTo-Json -Depth 8
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Chemin, $json, $utf8)
}

function Write-Result([bool]$Ok, [string]$Type, [string]$Message) {
    $donnees = [ordered]@{
        ok         = $Ok
        type       = $Type
        de         = [string]$j.from_version
        vers       = [string]$j.expected_version
        date       = [double]([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())
        message    = $Message
        journalise = $false
    }
    Write-JsonFile -Chemin $j.result -Donnees $donnees
    Write-Log ("Résultat : " + $Message)
}

function Get-NexusIci {
    # Seulement le NEXUS de ce dossier : un autre NEXUS (portable ailleurs, version installée) n'est pas touché.
    # Chemin illisible (autre session, droits) : on le compte, comme avant.
    @(Get-Process -Name "NEXUS" -ErrorAction SilentlyContinue | Where-Object {
        (-not $_.Path) -or ($_.Path -ieq [string]$j.app_exe)
    })
}

function Test-Protege([string]$Nom) {
    # Données posées à côté du programme (version portable) : jamais supprimées ni remplacées.
    foreach ($p in @($j.proteger)) { if ($Nom -ieq [string]$p) { return $true } }
    # Portable : seuls les fichiers du programme (liste « elements ») peuvent être supprimés ou remplacés ;
    # tout le reste du dossier (LibreHardwareMonitor, dossiers perso…) est laissé tel quel.
    $liste = @($j.elements | Where-Object { $_ })
    if ($liste.Count -gt 0) {
        foreach ($e in $liste) { if ($Nom -ieq [string]$e) { return $false } }
        return $true
    }
    return $false
}

function Move-Verrouilles([string]$Dossier) {
    # Un programme lancé par une ancienne version de NEXUS (navigateur, Spotify, jeu…) peut garder ouverte une DLL
    # du programme : impossible de la supprimer, mais Windows permet de la renommer. Elle est mise de côté
    # (*.verrouille-AAAAMMJJ-HHMMSS, effacée par NEXUS à un prochain démarrage) et la nouvelle prend sa place.
    if (-not (Test-Path -LiteralPath $Dossier)) { return }
    $suffixe = ".verrouille-" + (Get-Date -Format "yyyyMMdd-HHmmss")
    $fichiers = @(Get-ChildItem -LiteralPath $Dossier -File -Recurse -Force -ErrorAction SilentlyContinue |
                  Where-Object { $_.Name -notlike "*.verrouille-*" })
    foreach ($f in $fichiers) {
        # Fichier impossible à ouvrir en écriture exclusive (DLL chargée, accès refusé…) : mis de côté par précaution.
        $libre = $true
        try { $h = [System.IO.File]::Open($f.FullName, 'Open', 'ReadWrite', 'None'); $h.Close() }
        catch { $libre = $false }
        if (-not $libre) {
            try {
                Rename-Item -LiteralPath $f.FullName -NewName ($f.Name + $suffixe) -ErrorAction Stop
                Write-Log "Fichier encore utilisé par un autre programme, mis de côté : $($f.Name)"
            } catch { }
        }
    }
}

function Remove-Element([string]$Chemin) {
    # Un fichier tout juste libéré par NEXUS peut rester verrouillé quelques instants (antivirus, WebView2).
    for ($i = 0; $i -lt 10; $i++) {
        if (-not (Test-Path -LiteralPath $Chemin)) { return }
        try { Remove-Item -LiteralPath $Chemin -Recurse -Force -ErrorAction Stop; return } catch { Start-Sleep -Milliseconds 700 }
    }
    # Toujours verrouillé (DLL gardée par un autre programme) : fichiers verrouillés mis de côté, le reste effacé ;
    # la copie qui suit complète le dossier.
    if (Test-Path -LiteralPath $Chemin -PathType Container) {
        Move-Verrouilles $Chemin
        Get-ChildItem -LiteralPath $Chemin -File -Recurse -Force -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -notlike "*.verrouille-*" } |
            ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue }
        $reste = @(Get-ChildItem -LiteralPath $Chemin -File -Recurse -Force -ErrorAction SilentlyContinue |
                   Where-Object { $_.Name -notlike "*.verrouille-*" })
        if ($reste.Count -eq 0) { return }
    } else {
        try {
            $nom = Split-Path -Path $Chemin -Leaf
            Rename-Item -LiteralPath $Chemin -NewName ($nom + ".verrouille-" + (Get-Date -Format "yyyyMMdd-HHmmss")) -ErrorAction Stop
            return
        } catch { }
    }
    throw "impossible de remplacer $Chemin (fichier encore utilisé ?)"
}

function Stop-Nexus {
    # Laisse à NEXUS le temps de s'arrêter proprement, puis force si besoin.
    $limite = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $limite) {
        $restants = Get-NexusIci
        if ($restants.Count -eq 0) {
            Start-Sleep -Milliseconds 800      # laisse WebView2 et les DLL se libérer
            return
        }
        foreach ($p in $restants) {
            try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch { }
        }
        Start-Sleep -Milliseconds 500
    }
}

function Wait-Parent {
    try {
        $parent = Get-Process -Id ([int]$j.parent_pid) -ErrorAction SilentlyContinue
        if ($parent) { $null = $parent.WaitForExit(30000) }
    } catch {
        # Déjà arrêté : continue.
    }
}

function Test-Marker {
    if (-not (Test-Path -LiteralPath $j.marker)) { return $false }
    try {
        $m = Get-Content -LiteralPath $j.marker -Raw -Encoding UTF8 | ConvertFrom-Json
        return ([string]$m.version -eq [string]$j.expected_version) -and
               ([double]$m.date -ge [double]$j.started)
    } catch {
        return $false
    }
}

function Wait-Marker([int]$Timeout) {
    $limite = (Get-Date).AddSeconds($Timeout)
    while ((Get-Date) -lt $limite) {
        Start-Sleep -Seconds 2
        if (Test-Marker) { return $true }
    }
    return $false
}

function Start-App {
    if (-not (Test-Path -LiteralPath $j.app_exe)) {
        throw "exécutable introuvable : $($j.app_exe)"
    }
    $arguments = @()
    if ($j.restart_args) { $arguments = @($j.restart_args) }
    if ($arguments.Count -gt 0) {
        Start-Process -FilePath $j.app_exe -WorkingDirectory $j.app_dir -ArgumentList $arguments | Out-Null
    } else {
        Start-Process -FilePath $j.app_exe -WorkingDirectory $j.app_dir | Out-Null
    }
    Write-Log "NEXUS relancé : $($j.app_exe)"
}

function Restore-App {
    if (-not (Test-Path -LiteralPath $j.backup_dir)) {
        throw "sauvegarde introuvable : $($j.backup_dir)"
    }
    Stop-Nexus
    Get-ChildItem -LiteralPath $j.app_dir -Force -ErrorAction SilentlyContinue | ForEach-Object {
        if (-not (Test-Protege $_.Name)) { Remove-Element $_.FullName }
    }
    Get-ChildItem -LiteralPath $j.backup_dir -Force -ErrorAction Stop | ForEach-Object {
        if (-not (Test-Protege $_.Name)) {
            Copy-Item -LiteralPath $_.FullName -Destination $j.app_dir -Recurse -Force -ErrorAction Stop
        }
    }
    Write-Log "Ancienne installation restaurée depuis $($j.backup_dir)"
}

function Install-Portable {
    # Remplace chaque élément du programme (NEXUS.exe, _internal, lanceur, notice…) par celui de la nouvelle
    # version ; tout le reste du dossier (données, LibreHardwareMonitor, raccourcis…) reste tel quel.
    if (-not (Test-Path -LiteralPath (Join-Path $j.source_dir "NEXUS.exe"))) {
        throw "nouvelle version introuvable : $($j.source_dir)"
    }
    Get-ChildItem -LiteralPath $j.source_dir -Force -ErrorAction Stop | ForEach-Object {
        if (Test-Protege $_.Name) { return }
        $cible = Join-Path $j.app_dir $_.Name
        Remove-Element $cible
        Copy-Item -LiteralPath $_.FullName -Destination $j.app_dir -Recurse -Force -ErrorAction Stop
    }
    if (-not (Test-Path -LiteralPath $j.app_exe)) {
        throw "NEXUS.exe n'a pas été remis en place"
    }
    Write-Log "Version portable $($j.expected_version) copiée dans $($j.app_dir)"
}

function Clear-Travail {
    Remove-Item -LiteralPath $j.marker -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $Job -Force -ErrorAction SilentlyContinue
    if ($j.action -eq "portable" -and $j.source_dir) {
        # maj\natif\X.Y.Z (fichiers extraits + .sha256), réussite ou échec : ~100 Mo à ne pas laisser traîner
        try {
            $travail = Split-Path -Path (Split-Path -Path $j.source_dir -Parent) -Parent
            if ((Split-Path -Path $travail -Leaf) -eq [string]$j.expected_version) {
                Remove-Item -LiteralPath $travail -Recurse -Force -ErrorAction SilentlyContinue
            }
        } catch { }
    }
}

function Get-FichierBloque([string]$Journal) {
    # Journal Inno : « Dest filename: … » puis « DeleteFile … in use » pour le fichier qui n'a pas pu être remplacé.
    if (-not $Journal -or -not (Test-Path -LiteralPath $Journal)) { return "" }
    $dernier = ""
    foreach ($l in Get-Content -LiteralPath $Journal -ErrorAction SilentlyContinue) {
        if ($l -match 'Dest filename:\s*(.+)$') { $dernier = $Matches[1].Trim() }
        elseif ($dernier -and $l -match 'DeleteFile|MoveFile|in use') { return $dernier }
    }
    return ""
}

function Get-Bloqueurs {
    # Programmes (autres que ce script) qui ont chargé un fichier du dossier de NEXUS : nommés dans le journal
    # et dans le message d'échec, pour savoir lequel fermer.
    $racine = ([string]$j.app_dir).TrimEnd('\') + '\'
    $noms = @()
    foreach ($p in @(Get-Process -ErrorAction SilentlyContinue)) {
        if ($p.Id -eq $PID) { continue }
        try {
            $m = @($p.Modules | Where-Object { $_.FileName -and $_.FileName.StartsWith($racine, [System.StringComparison]::OrdinalIgnoreCase) })
        } catch { continue }
        if ($m.Count -gt 0) { $noms += "$($p.ProcessName).exe" }
    }
    @($noms | Select-Object -Unique)
}

function Install-NouvelleVersion {
    # Code 5 : un fichier de l'ancienne version n'a pas pu être remplacé (encore ouvert par un programme, ou tout
    # juste libéré : antivirus, fin de NEXUS). Souvent passager : on met de côté ce qui est verrouillé et on réessaie.
    $pauses = @(0, 5, 15)
    $code = -1
    $detail = ""
    for ($essai = 1; $essai -le $pauses.Count; $essai++) {
        if ($pauses[$essai - 1] -gt 0) {
            Write-Log "Nouvel essai dans $($pauses[$essai - 1]) s"
            Start-Sleep -Seconds $pauses[$essai - 1]
            Stop-Nexus
        }
        $journal = [string]$j.installer_log
        if ($essai -gt 1) { $journal = $journal -replace '\.log$', "-essai$essai.log" }
        $ligne = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CLOSEAPPLICATIONS /DIR="' +
                 [string]$j.app_dir + '" /LOG="' + $journal + '"'
        Move-Verrouilles (Join-Path $j.app_dir "_internal")
        Write-Log "Installeur (essai $essai) : $($j.installer)"
        $p = Start-Process -FilePath $j.installer -ArgumentList $ligne -Wait -PassThru
        $code = $p.ExitCode
        Write-Log "Installeur terminé, code $code"
        if ($code -ne 5) { break }  # réussite, ou autre échec : réessayer ne changerait rien
        $fichier = Get-FichierBloque $journal
        $qui = @(Get-Bloqueurs)
        $detail = ""
        if ($fichier) { $detail = " : " + (Split-Path -Path $fichier -Leaf) + " encore utilisé" }
        if ($qui.Count -gt 0) { $detail += " par " + ($qui -join ", ") }
        Write-Log ("Fichier non remplacé : " + $(if ($fichier) { $fichier } else { "?" }) +
                   " ; programmes qui utilisent des fichiers de NEXUS : " + $(if ($qui.Count) { $qui -join ", " } else { "aucun visible" }))
    }
    if ($code -notin @(0, 3010)) {
        throw "l'installeur a échoué (code $code$detail)"
    }
    if (-not (Test-Path -LiteralPath $j.app_exe)) {
        throw "l'installeur n'a pas remis NEXUS.exe en place"
    }
}

try {
    Write-Log "Début de la mise à jour ($($j.action), $($j.from_version) -> $($j.expected_version))"
    Wait-Parent
    Stop-Nexus

    if ($j.action -eq "restore") {
        Restore-App
        Start-App
        if (Wait-Marker ([int]$j.timeout)) {
            Write-Result $true "retour" ("Retour à la version " + $j.expected_version + " effectué (tes données sont conservées).")
            Clear-Travail
            exit 0
        }
        throw "la version restaurée n'a pas confirmé son démarrage"
    }

    if ($j.action -eq "portable") {
        Install-Portable
        Start-App
        if (Wait-Marker ([int]$j.timeout)) {
            Write-Result $true "installation" ("Mise à jour vers la version " + $j.expected_version + " réussie.")
            Clear-Travail
            exit 0
        }
        throw "la nouvelle version n'a pas confirmé son démarrage"
    }

    Install-NouvelleVersion
    Start-App
    if (Wait-Marker ([int]$j.timeout)) {
        $note = ""
        if ($j.signature_note) { $note = " " + ([string]$j.signature_note).TrimEnd(".") + "." }
        Write-Result $true "installation" ("Mise à jour vers la version " + $j.expected_version + " réussie." + $note)
        Clear-Travail
        try {
            Remove-Item -LiteralPath (Split-Path -Path $j.installer -Parent) -Recurse -Force -ErrorAction SilentlyContinue
        } catch { }
        exit 0
    }

    throw "la nouvelle version n'a pas confirmé son démarrage"
} catch {
    $erreur = $_.Exception.Message
    Write-Log "ERREUR : $erreur"
    try {
        if ($j.action -eq "install" -or $j.action -eq "portable") {
            Stop-Nexus
            Restore-App
            Start-App
            $message = "La mise à jour vers la version $($j.expected_version) a échoué : $erreur. " +
                       "La version $($j.from_version) a été restaurée automatiquement."
            Write-Result $false "rollback" $message
        } else {
            $message = "Le retour à la version $($j.expected_version) a échoué ($erreur)."
            Write-Result $false "retour" $message
        }
    } catch {
        $seconde = $_.Exception.Message
        Write-Log "ERREUR pendant la restauration : $seconde"
        Write-Result $false "rollback" ("Mise à jour impossible ($erreur) et restauration impossible ($seconde). " +
                                      "Réinstalle NEXUS avec l'installeur de la version voulue.")
    }
    Clear-Travail
    exit 1
}
