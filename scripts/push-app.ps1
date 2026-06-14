$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

function Invoke-Git {
    param(
        [Parameter(Mandatory)]
        [string[]] $Arguments
    )

    & git @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Git command failed: git $($Arguments -join ' ')"
    }
}

function Test-UnsafePath {
    param(
        [Parameter(Mandatory)]
        [string] $Path
    )

    $normalized = $Path.Replace('\', '/')
    $unsafePattern = '(^|/)(\.env($|\.)|google-services\.json$|GoogleService-Info\.plist$|sentry\.properties$|local\.properties$|keystores?/|node_modules/|build/|dist-e2e/|test-results/|\.gradle/|\.expo/|\.idea/|\.vs/|\.tmp-|session[^/]*\.(png|xml)$)|\.(apk|aab|jks|keystore|log|tmp)$'

    return $normalized -match $unsafePattern
}

try {
    Invoke-Git -Arguments @('rev-parse', '--is-inside-work-tree')
    Invoke-Git -Arguments @('remote', 'get-url', 'origin')

    # Include modifications and deletions for files Git already tracks.
    Invoke-Git -Arguments @('add', '-u', '--', '.')

    $approvedDirectories = @(
        '__mocks__',
        '__tests__',
        'assets',
        'docs',
        'functions/src',
        'scripts',
        'src',
        'android/app/src/main'
    )

    $approvedRootFiles = @(
        '.firebaserc',
        '.gitignore',
        '.prettierrc',
        'AGENTS.md',
        'App.tsx',
        'app.config.ts',
        'app.json',
        'babel.config.js',
        'commitlint.config.js',
        'eslint.config.js',
        'firebase.json',
        'firestore.rules',
        'index.ts',
        'jest-setup.js',
        'metro.config.js',
        'package-lock.json',
        'package.json',
        'Push App.cmd',
        'tsconfig.json'
    )

    $approvedExtensions = @(
        '.c',
        '.cpp',
        '.css',
        '.gradle',
        '.h',
        '.html',
        '.java',
        '.jpeg',
        '.jpg',
        '.js',
        '.json',
        '.kt',
        '.kts',
        '.md',
        '.mjs',
        '.png',
        '.properties',
        '.svg',
        '.ts',
        '.tsx',
        '.ttf',
        '.webp',
        '.xml'
    )

    $newFiles = @()

    foreach ($directory in $approvedDirectories) {
        if (-not (Test-Path -LiteralPath $directory)) {
            continue
        }

        $newFiles += Get-ChildItem -LiteralPath $directory -Recurse -File |
            Where-Object {
                $relativePath = [System.IO.Path]::GetRelativePath($projectRoot, $_.FullName)
                $approvedExtensions -contains $_.Extension.ToLowerInvariant() -and
                -not (Test-UnsafePath -Path $relativePath)
            } |
            ForEach-Object { [System.IO.Path]::GetRelativePath($projectRoot, $_.FullName) }
    }

    foreach ($file in $approvedRootFiles) {
        if ((Test-Path -LiteralPath $file -PathType Leaf) -and -not (Test-UnsafePath -Path $file)) {
            $newFiles += $file
        }
    }

    foreach ($file in $newFiles | Sort-Object -Unique) {
        Invoke-Git -Arguments @('add', '-f', '--', $file)
    }

    $unsafeStagedFiles = @(& git diff --cached --name-only --diff-filter=ACMR) |
        Where-Object { Test-UnsafePath -Path $_ }
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not inspect staged file paths.'
    }
    if ($unsafeStagedFiles.Count -gt 0) {
        $restoreArguments = @('restore', '--staged', '--') + $unsafeStagedFiles
        Invoke-Git -Arguments $restoreArguments
        throw "Unsafe files were removed from staging: $($unsafeStagedFiles -join ', ')"
    }

    & git diff --cached --quiet
    if ($LASTEXITCODE -eq 0) {
        Write-Host 'Nothing to commit or push.'
        exit 0
    }
    if ($LASTEXITCODE -ne 1) {
        throw 'Could not inspect staged changes.'
    }

    Invoke-Git -Arguments @('commit', '--no-verify', '-m', 'Automatic project update')

    $branch = (& git branch --show-current).Trim()
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($branch)) {
        throw 'Could not determine the current Git branch.'
    }

    Invoke-Git -Arguments @('push', '--no-verify', '-u', 'origin', $branch)
    Write-Host "Successfully pushed branch '$branch' to GitHub."
}
catch {
    Write-Host ''
    Write-Host "Push failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
