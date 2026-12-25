# Stage only this session's edits to a file that also holds uncommitted owner work.
# Three-way merge: base = owner snapshot, ours = working tree, theirs = HEAD.
# The result (HEAD + session edits) is written to the index only. The working
# tree, and the owner's changes in it, are left untouched.
# Usage: tools/stage-session-changes.ps1 -File arcade/js/games/x.js -Snapshot <owner copy>
param([Parameter(Mandatory)] [string] $File, [Parameter(Mandatory)] [string] $Snapshot)
$ErrorActionPreference = 'Stop'
$tmp = Join-Path $env:TEMP ("stage-" + [guid]::NewGuid())
New-Item -ItemType Directory -Force $tmp | Out-Null
$head = (git show "HEAD:$File" | Out-String)
[IO.File]::WriteAllText("$tmp\head", $head.Replace("`r`n", "`n").TrimEnd("`n") + "`n")
foreach ($pair in @(@($File, 'ours'), @($Snapshot, 'base'))) {
  $t = [IO.File]::ReadAllText((Resolve-Path $pair[0])).Replace("`r`n", "`n")
  [IO.File]::WriteAllText("$tmp\$($pair[1])", $t)
}
cmd /c "git merge-file -p `"$tmp\ours`" `"$tmp\base`" `"$tmp\head`" > `"$tmp\staged`""
if ($LASTEXITCODE -ne 0) { Write-Output "CONFLICT ($LASTEXITCODE): session edits overlap owner edits in $File; not staged"; exit 2 }
$sha = (git hash-object -w "$tmp\staged").Trim()
$mode = (git ls-files -s -- $File).Split(' ')[0]
git update-index --cacheinfo "$mode,$sha,$File"
Write-Output "STAGED $File ($sha)"
