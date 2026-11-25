# Where a deploy would go, as whom, and what variables are set.
#
# NETLIFY_AUTH_TOKEN is cleared first: the machine has that name set to a
# line of Russian text rather than a token, and the CLI dies on it.
#
# ASCII only: Windows PowerShell 5.1 reads .ps1 as ANSI.

$env:NETLIFY_AUTH_TOKEN = ''

Write-Host '--- status ---'
npx --yes netlify status

Write-Host ''
Write-Host '--- env keys (names only) ---'
npx --yes netlify env:list --plain | ForEach-Object { ($_ -split '=')[0] }
