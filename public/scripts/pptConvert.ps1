<#
.SYNOPSIS
    PPT -> 图片 + 清单：把 ppt\ 目录下的 PPT 每页导出为 PNG，并生成 data\ppt清单.json
.DESCRIPTION
    由 Excel转JSON服务.bat 在拉取 PPT 之后调用。
    - 优先用 Microsoft PowerPoint COM，失败则回退 WPS 演示（Kwpp.Application）
    - 每页导出到 ppt\<文件名>\slide-NNN.png（独立于 img\，不会被 Excel 转换清空）
    - 清单供大屏 /ppt 页面读取，实现「临时界面用 PPT 展示、不必写代码」
    - 所有关键事件写入 run_log.txt
.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\pptConvert.ps1
#>
param(
    # 数据根目录：脚本已收敛到 public\scripts，数据目录 data/ppt 在其上一级 public 根
    [string]$BaseDir = (Split-Path -Parent $PSScriptRoot),
    [string]$SrcDirName = 'ppt',
    [int]$SlideWidth = 1600
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Log([string]$msg) {
    $ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $line = "[$ts] $msg"
    Write-Host $line
    try {
        $logPath = Join-Path $PSScriptRoot 'run_log.txt' # 日志跟随脚本所在 scripts 目录
        Add-Content -LiteralPath $logPath -Value $line -Encoding UTF8
    } catch { }
}

$srcDir  = Join-Path $BaseDir $SrcDirName
$listDir = Join-Path $BaseDir 'data'
$listPath = Join-Path $listDir 'ppt-manifest.json'

Log '==== PPT export start ===='

New-Item -ItemType Directory -Force -Path $srcDir, $listDir | Out-Null

if (-not (Test-Path -LiteralPath $srcDir)) {
    Log "[WARN] PPT source folder not found: $srcDir"
}

# 取所有 PPT 文件（跳过 Office 临时文件 ~$）
$files = @()
if (Test-Path -LiteralPath $srcDir) {
    $files = Get-ChildItem -LiteralPath $srcDir -File |
             Where-Object { $_.Extension -in @('.ppt', '.pptx', '.pptm') -and -not $_.Name.StartsWith('~$') } |
             Sort-Object Name
}

$decks = @()
$appKind = ''

if ($files.Count -eq 0) {
    Log '[INFO] No PPT files found in ppt\ - will emit an empty manifest.'
} else {
    # 探测一次 COM 引擎名称，实际导出时每个 PPT 用独立实例（避免多文件复用时 COM 状态异常）
    foreach ($progId in @('PowerPoint.Application', 'Kwpp.Application')) {
        try {
            $probe = New-Object -ComObject $progId
            $appKind = if ($progId -eq 'PowerPoint.Application') { 'Microsoft PowerPoint' } else { 'WPS Presentation' }
            try { $probe.Quit() } catch { }
            [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($probe)
            Log "[OK] COM engine: $appKind"
            break
        } catch {
            Log "[WARN] COM unavailable: $progId - $($_.Exception.Message)"
        }
    }
    if (-not $appKind) {
        Log '[ERROR] Neither PowerPoint nor WPS COM is available. PPT slides will not be exported.'
    }

    $deckTotal = $files.Count
    $deckIdx = 0
    foreach ($f in $files) {
        $deckIdx++
        $deckName = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
        $outDir = Join-Path $srcDir $deckName
        New-Item -ItemType Directory -Force -Path $outDir | Out-Null
        # 清掉该 PPT 的旧图，避免页数变少后残留
        $oldSlides = @(Get-ChildItem -LiteralPath $outDir -File -Filter 'slide-*.png' -ErrorAction SilentlyContinue)
        foreach ($old in $oldSlides) {
            try { [System.IO.File]::Delete($old.FullName) } catch { }
        }

        Log "[$deckIdx/$deckTotal] [$deckName] 开始处理: $($f.Name)"
        $app = $null
        $pres = $null
        try {
            # 每个 PPT 独立实例：PowerPoint COM 连续打开多个文件时第二次会 E_FAIL
            foreach ($progId in @('PowerPoint.Application', 'Kwpp.Application')) {
                try { $app = New-Object -ComObject $progId; break } catch { }
            }
            if (-not $app) { throw 'COM unavailable' }

            $pres = $app.Presentations.Open($f.FullName, $true, $false, $false)
            $slideCount = $pres.Slides.Count
            $sw = [double]$pres.PageSetup.SlideWidth
            $sh = [double]$pres.PageSetup.SlideHeight
            $height = if ($sw -gt 0) { [int][Math]::Round($SlideWidth * $sh / $sw) } else { [int]($SlideWidth * 9 / 16) }

            $slides = @()
            Log "[$deckName] 开始导出: $slideCount 页"
            for ($i = 1; $i -le $slideCount; $i++) {
                $slide = $pres.Slides.Item($i)
                $outName = 'slide-{0:D3}.png' -f $i
                $outPath = Join-Path $outDir $outName
                try {
                    $slide.Export($outPath, 'PNG', $SlideWidth, $height)
                    $slides += [pscustomobject]@{
                        n   = $i
                        src = "ppt/$deckName/$outName"
                        w   = $SlideWidth
                        h   = $height
                    }
                    Log "[$deckName] [$i/$slideCount] 已导出: $outName"
                } catch {
                    Log "[$deckName] [$i/$slideCount] [WARN] 导出失败: $($_.Exception.Message)"
                }
            }
            $decks += [pscustomobject]@{
                id         = $deckName
                name       = $deckName
                file       = $f.Name
                slideCount = $slideCount
                exported   = $slides.Count
                slides     = $slides
            }
            Log "[$deckIdx/$deckTotal] [$deckName] 完成: $($slides.Count)/$slideCount 页"
        } catch {
            Log "[$deckName] [ERROR] open/export failed: $($_.Exception.Message)"
        } finally {
            if ($pres) {
                try { $pres.Close() } catch { }
                [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($pres)
            }
            if ($app) {
                try { $app.Quit() } catch { }
                [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($app)
            }
            [GC]::Collect()
            [GC]::WaitForPendingFinalizers()
        }
    }
}

# ---------- 写清单（UTF-8 无 BOM，前端可直接 JSON.parse） ----------
$manifest = [ordered]@{
    generatedAt = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
    sourceDir   = $SrcDirName
    engine      = $appKind
    deckCount   = $decks.Count
    decks       = @($decks)
}
$json = $manifest | ConvertTo-Json -Depth 8
[System.IO.File]::WriteAllText($listPath, $json, (New-Object System.Text.UTF8Encoding($false)))
Log "[OK] manifest written: $listPath (decks=$($decks.Count))"
Log '==== PPT export end ===='
