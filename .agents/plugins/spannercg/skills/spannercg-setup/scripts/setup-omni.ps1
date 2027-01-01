<#
.SYNOPSIS
    Bootstrap local Spanner Omni in Docker Desktop on Windows, configure
    SpannerCG on this machine, and index or sync this repository using local
    gitignored .spannercg/ state plus a temporary SCIP overlay.

.PARAMETER NoScip
    Skip the scip-typescript overlay (--no-scip-guard).

.PARAMETER Rebuild
    Drop the remote graph and rebuild from scratch.

.PARAMETER Help
    Show usage information and exit.
#>
[CmdletBinding()]
param(
    [switch]$NoScip,
    [switch]$Rebuild,
    [switch]$Help
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if ($Help) {
    Write-Output "Usage: .\setup-omni.ps1 [-NoScip] [-Rebuild] [-Help]"
    Write-Output "  Starts local Spanner Omni, configures %APPDATA%\spannercg\config.json,"
    Write-Output "  and indexes or syncs this repository (with scip-typescript by default)."
    Write-Output "  -Rebuild  Drop the remote graph and rebuild from scratch."
    Write-Output "  -NoScip   Skip the scip-typescript overlay (--no-scip-guard)."
    exit 0
}

$SpannerCgVersion = "0.1.19"
$ScipTsVersion = "0.6.2"
$OmniImage = "us-docker.pkg.dev/spanner-omni/images/spanner-omni:2026.r4-lts.1"
$ContainerName = if ($env:SPANNERCG_OMNI_CONTAINER) { $env:SPANNERCG_OMNI_CONTAINER } else { "spannercg-omni" }
$VolumeName = if ($env:SPANNERCG_OMNI_VOLUME) { $env:SPANNERCG_OMNI_VOLUME } else { "spannercg-omni" }
$Endpoint = if ($env:SPANNERCG_OMNI_ENDPOINT) { $env:SPANNERCG_OMNI_ENDPOINT } else { "127.0.0.1:15000" }
$OmniCpus = if ($env:SPANNERCG_OMNI_CPUS) { $env:SPANNERCG_OMNI_CPUS } else { "2" }

$RepoRoot = (git rev-parse --show-toplevel 2>$null)
if (-not $RepoRoot) {
    $RepoRoot = (Get-Location).Path
}
Set-Location $RepoRoot

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Error: node >= 22.16.0 is required."
}
$nodeVer = (& node --version).Trim()
$verParts = $nodeVer.TrimStart("v") -split "\."
$maj = [int]$verParts[0]
$min = if ($verParts.Length -gt 1) { [int]$verParts[1] } else { 0 }
if (-not ($maj -gt 22 -or ($maj -eq 22 -and $min -ge 16))) {
    throw "Error: node $nodeVer is too old; SpannerCG requires >= 22.16.0."
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Error: docker is required to run local Spanner Omni."
}

function Invoke-SpannerCg {
    param([string[]]$Arguments)
    if (Get-Command spannercg -ErrorAction SilentlyContinue) {
        & spannercg @Arguments
    } else {
        & npx -y "@google-cloud/spannercg@$SpannerCgVersion" @Arguments
    }
}

$EndpointParts = $Endpoint -split ":"
$Port = $EndpointParts[-1]
if ($EndpointParts.Length -ge 2) {
    $HostAddr = ($EndpointParts[0..($EndpointParts.Length - 2)] -join ":")
} else {
    $HostAddr = "127.0.0.1"
}
if ($HostAddr -eq "localhost") {
    $HostAddr = "127.0.0.1"
}

# Start or create the persistent Spanner Omni container.
# Note: Docker Desktop on Windows does not expose --network host to loopback
# by default, and start-single-server binds only to container localhost unless
# --listen-addresses 0.0.0.0 is passed. Mapping to 127.0.0.1 keeps it local.
$null = & docker container inspect $ContainerName 2>$null
if ($LASTEXITCODE -eq 0) {
    $isRunning = (& docker container inspect -f '{{.State.Running}}' $ContainerName).Trim()
    if ($isRunning -ne "true") {
        Write-Output "Starting stopped container $ContainerName..."
        $null = & docker start $ContainerName
        if ($LASTEXITCODE -ne 0) {
            throw "Error: failed to start container $ContainerName."
        }
    }
} else {
    Write-Output "Creating container $ContainerName ($OmniImage)..."
    $null = & docker run -d `
        --name $ContainerName `
        --restart unless-stopped `
        -p "127.0.0.1:${Port}:15000" `
        --cpus="$OmniCpus" `
        -v "${VolumeName}:/spanner" `
        $OmniImage start-single-server --listen-addresses 0.0.0.0
    if ($LASTEXITCODE -ne 0) {
        throw "Error: failed to create container $ContainerName."
    }
}

Write-Output "Waiting for Spanner Omni at ${HostAddr}:${Port}..."
$ready = $false
for ($i = 0; $i -lt 45; $i++) {
    $logs = (& docker logs $ContainerName 2>&1) -join "`n"
    if ($logs -match "Spanner is ready") {
        try {
            $tcp = New-Object System.Net.Sockets.TcpClient
            $tcp.Connect($HostAddr, [int]$Port)
            $tcp.Close()
            $ready = $true
            break
        } catch {
            # Wait for port forwarder to accept connections.
        }
    }
    Start-Sleep -Seconds 2
}
if (-not $ready) {
    & docker logs --tail 40 $ContainerName
    throw "Error: Spanner Omni did not become ready on ${HostAddr}:${Port} within 90s."
}

$AppDataConfig = Join-Path $env:APPDATA "spannercg\config.json"
$HomeConfig = Join-Path $env:USERPROFILE ".config\spannercg\config.json"
if (-not (Test-Path $AppDataConfig) -and -not (Test-Path $HomeConfig)) {
    Write-Output "Configuring SpannerCG for local Spanner Omni ($Endpoint)..."
    if (Get-Command spannercg -ErrorAction SilentlyContinue) {
        "n" | & spannercg setup --backend omni --endpoint $Endpoint
    } else {
        "n" | & npx -y "@google-cloud/spannercg@$SpannerCgVersion" setup --backend omni --endpoint $Endpoint
    }
    if ($LASTEXITCODE -ne 0) {
        throw "Error: SpannerCG setup failed."
    }
}

$RepoId = ""
if (Test-Path "spannercg.json") {
    $cfg = Get-Content "spannercg.json" -Raw | ConvertFrom-Json
    if ($cfg.PSObject.Properties["repoId"] -and $cfg.repoId) {
        $RepoId = [string]$cfg.repoId
    }
}
if (-not $RepoId) {
    $RepoId = "zvirb/comandind"
}

$AlreadyIndexed = $false
$IndexedSha = ""
$reposRaw = (& { Invoke-SpannerCg @("repos", "--json") } 2>$null) -join "`n"
if ($LASTEXITCODE -eq 0 -and $reposRaw.Trim()) {
    try {
        $reposData = $reposRaw | ConvertFrom-Json
        $repoList = if ($reposData -is [System.Array]) { $reposData } elseif ($reposData.PSObject.Properties["repos"]) { $reposData.repos } else { @() }
        foreach ($r in $repoList) {
            $id = if ($r -is [string]) { $r } elseif ($r.PSObject.Properties["repoId"]) { [string]$r.repoId } elseif ($r.PSObject.Properties["id"]) { [string]$r.id } elseif ($r.PSObject.Properties["name"]) { [string]$r.name } else { "" }
            if ($id -eq $RepoId) {
                $AlreadyIndexed = $true
                if ($r -isnot [string] -and $r.PSObject.Properties["headSha"] -and $r.headSha) {
                    $IndexedSha = [string]$r.headSha
                }
                break
            }
        }
    } catch {
        $AlreadyIndexed = $false
    }
}

$CurrentSha = (& git rev-parse HEAD 2>$null)
if ($CurrentSha) {
    $CurrentSha = $CurrentSha.Trim()
}
$DirtyStatus = (& git status --porcelain) -join "`n"

if (-not $Rebuild -and $AlreadyIndexed -and (Test-Path ".spannercg") -and $CurrentSha -and ($IndexedSha -eq $CurrentSha) -and -not $DirtyStatus) {
    $shortSha = $CurrentSha.Substring(0, [Math]::Min(8, $CurrentSha.Length))
    Write-Output "SpannerCG graph for $RepoId is already up to date at $shortSha."
    Invoke-SpannerCg @("status", "--repo", $RepoId)
    exit $LASTEXITCODE
}

$ScipArgs = @()
$ScipDir = ""
$PrevRepoIdEnv = $env:SPANNERCG_REGISTRY_REPO_ID

try {
    if (-not $NoScip -and (Test-Path "tsconfig.json")) {
        $ScipDir = Join-Path $env:TEMP ("scip-" + [guid]::NewGuid().ToString("N"))
        New-Item -ItemType Directory -Path $ScipDir | Out-Null
        $ScipFile = Join-Path $ScipDir "index-js.scip"
        Write-Output "Building temporary scip-typescript overlay in $ScipDir..."
        & npx -y "@sourcegraph/scip-typescript@$ScipTsVersion" index --output $ScipFile
        if ($LASTEXITCODE -ne 0) {
            throw "Error: scip-typescript indexing failed with exit code $LASTEXITCODE."
        }
        $ScipArgs += @("--scip", $ScipDir)
    } elseif ($NoScip) {
        $ScipArgs += "--no-scip-guard"
    }

    $env:SPANNERCG_REGISTRY_REPO_ID = $RepoId

    if ($Rebuild -or ($AlreadyIndexed -and -not (Test-Path ".spannercg"))) {
        if ($AlreadyIndexed) {
            Write-Output "Dropping remote graph for $RepoId before rebuilding with local .spannercg/ state..."
            Invoke-SpannerCg @("drop-repo", "--yes", $RepoId)
            if ($LASTEXITCODE -ne 0) {
                throw "Error: failed to drop remote graph for $RepoId."
            }
        }
        if (Test-Path ".spannercg") {
            Remove-Item -Recurse -Force ".spannercg"
        }
        Write-Output "Indexing $RepoId into local Spanner Omni..."
        $idxArgs = @("index", "--store-source") + $ScipArgs
        if (Get-Command spannercg -ErrorAction SilentlyContinue) {
            "`n`n" | & spannercg @idxArgs
        } else {
            "`n`n" | & npx -y "@google-cloud/spannercg@$SpannerCgVersion" @idxArgs
        }
    } elseif ($AlreadyIndexed -and (Test-Path ".spannercg")) {
        Write-Output "Syncing existing SpannerCG graph for $RepoId..."
        $syncArgs = @("sync", "--store-source") + $ScipArgs
        Invoke-SpannerCg $syncArgs
    } else {
        Write-Output "Indexing $RepoId into local Spanner Omni..."
        $idxArgs = @("index", "--store-source") + $ScipArgs
        if (Get-Command spannercg -ErrorAction SilentlyContinue) {
            "`n`n" | & spannercg @idxArgs
        } else {
            "`n`n" | & npx -y "@google-cloud/spannercg@$SpannerCgVersion" @idxArgs
        }
    }

    if ($LASTEXITCODE -ne 0) {
        throw "Error: SpannerCG index/sync failed with exit code $LASTEXITCODE."
    }
} finally {
    if ($null -eq $PrevRepoIdEnv) {
        Remove-Item Env:SPANNERCG_REGISTRY_REPO_ID -ErrorAction SilentlyContinue
    } else {
        $env:SPANNERCG_REGISTRY_REPO_ID = $PrevRepoIdEnv
    }
    if ($ScipDir -and (Test-Path $ScipDir)) {
        Remove-Item -Recurse -Force $ScipDir -ErrorAction SilentlyContinue
    }
}

Invoke-SpannerCg @("status", "--repo", $RepoId)
exit $LASTEXITCODE
