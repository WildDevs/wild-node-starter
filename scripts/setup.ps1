# Wild Node Starter setup (PowerShell twin of scripts/setup.sh)
# The heavy lifting lives in scripts/mount.mjs; this wrapper only prompts.
[CmdletBinding()]
param(
  [string]$Name,
  [string]$Slug,
  [string]$Profile,
  [string]$Dialect,
  [string]$Port,
  [string]$Pm,
  [string]$Views,
  [string]$DbUrl,
  [switch]$ReinitGit,
  [switch]$NoInstall
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

function Ask([string]$Prompt, [string]$Default) {
  $answer = Read-Host "$Prompt [$Default]"
  if ([string]::IsNullOrWhiteSpace($answer)) { return $Default }
  return $answer
}

Write-Host 'Project setup'

if (-not $Name) { $Name = Ask 'Project name' 'My App' }
if (-not $Slug) {
  do { $Slug = Ask 'Repository slug (lowercase, a-z 0-9 and hyphens)' 'my-app' }
  while ($Slug -notmatch '^[a-z0-9]+(-[a-z0-9]+)*$')
}
if (-not $Profile) {
  Write-Host 'Available profiles:'
  Get-ChildItem (Join-Path $root 'profiles') -Filter '*.json' | ForEach-Object { Write-Host "  - $($_.BaseName)" }
  $Profile = Ask 'Profile' 'fastify-sequelize'
}
if (-not $Dialect) { $Dialect = Ask 'Database dialect (sqlite, postgres, mysql, mariadb)' 'sqlite' }
if (-not $Port) { $Port = Ask 'HTTP port' '3000' }
if (-not $Pm) { $Pm = Ask 'Package manager (npm, pnpm, yarn, bun)' 'npm' }
if ($Dialect -ne 'sqlite' -and -not $DbUrl) { $DbUrl = Ask 'Database URL' '' }
if (-not $Views) { $Views = Ask 'HTML pages with a view engine? (none, ejs, eta, twig, dot, jsx; ejs recommended)' 'none' }
$Rbac = Ask 'Login, roles and permissions (RBAC)? (y/N)' 'n'
if ($Rbac -match '^(y|Y|yes|ja)$') { $Auth = 'session' } else { $Auth = 'allow-all' }

$arguments = @(
  (Join-Path $root 'scripts/mount.mjs'),
  '--name', $Name, '--slug', $Slug, '--profile', $Profile,
  '--dialect', $Dialect, '--port', $Port, '--pm', $Pm
)
if ($DbUrl) { $arguments += @('--db-url', $DbUrl) }
if ($Views -and $Views -ne 'none') { $arguments += @('--views', $Views) }
if ($Auth) { $arguments += @('--auth', $Auth) }
if ($ReinitGit) { $arguments += '--reinit-git' }

& node $arguments
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not $NoInstall) {
  Write-Host "Installing dependencies with $Pm..."
  Push-Location $root
  try {
    switch ($Pm) {
      'npm' { npm install }
      'pnpm' { pnpm install }
      'yarn' { yarn install }
      'bun' { bun install }
      default { Write-Error "Unknown package manager: $Pm"; exit 2 }
    }
  } finally { Pop-Location }
}
