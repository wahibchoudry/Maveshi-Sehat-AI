# Creates the key that release versions of the app are signed with. Run it once:
#   powershell -ExecutionPolicy Bypass -File create-signing-key.ps1
# The key and its password are kept outside the project and must never be committed.
param([string]$Folder = (Join-Path $env:USERPROFILE '.maveshi-sehat'))
$ErrorActionPreference = 'Stop'

function Read-NewPassword {
    while ($true) {
        $first = (New-Object Net.NetworkCredential('', (Read-Host 'New password (at least 12 characters)' -AsSecureString))).Password
        if ($first -cnotmatch '^[\x21-\x7e]{12,}$') {
            Write-Host 'Please use at least 12 English letters, digits or signs, without spaces.' -ForegroundColor Yellow
            continue
        }
        $second = (New-Object Net.NetworkCredential('', (Read-Host 'The same password again' -AsSecureString))).Password
        if ($first -ceq $second) { return $first }
        Write-Host 'The two passwords are different. Please try again.' -ForegroundColor Yellow
    }
}

$key = Join-Path $Folder 'release.jks'
$settings = Join-Path $Folder 'signing.properties'
if ((Test-Path $key) -or (Test-Path $settings)) {
    Write-Host "There is already a signing key in $Folder. Nothing was changed." -ForegroundColor Yellow
    exit 1
}
$places = @("$env:JAVA_HOME\bin\keytool.exe", "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe")
$keytool = $places | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $keytool) { throw 'keytool was not found. Install Android Studio or set JAVA_HOME.' }

Write-Host 'Choose the password of the Maveshi Sehat signing key and save it in a safe place.'
$password = Read-NewPassword
New-Item -ItemType Directory -Force $Folder | Out-Null
try {
    $env:SIGNING_PASSWORD = $password # Not on the command line, where other programs could read it
    & $keytool -genkeypair -keystore $key -storetype PKCS12 -alias maveshi-sehat -keyalg RSA -keysize 4096 -validity 18250 `
        -dname 'CN=Maveshi Sehat AI, C=PK' -storepass:env SIGNING_PASSWORD -keypass:env SIGNING_PASSWORD
    if ($LASTEXITCODE -ne 0) { throw 'The key could not be created.' }
} finally {
    Remove-Item Env:SIGNING_PASSWORD
}
$lines = 'storeFile=release.jks', 'keyAlias=maveshi-sehat', "password=$($password.Replace('\', '\\'))"
[IO.File]::WriteAllLines($settings, $lines)

Write-Host "Done. The key is in $Folder." -ForegroundColor Green
Write-Host 'Copy that folder to a private place outside this computer. Without it the app can never be updated again.'
