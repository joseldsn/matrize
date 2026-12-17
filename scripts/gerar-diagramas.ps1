#requires -Version 7
<#
.SYNOPSIS
  Gera as imagens das fontes de docs/diagramas em docs/diagramas/render, usando Docker.
.PARAMETER UseKroki
  Usa um Kroki que já esteja no ar (docker run -d -p 8000:8000 yuzutech/kroki), em vez das imagens do Docker.
.EXAMPLE
  pnpm diagramas
#>
param(
  [switch]$UseKroki,
  [string]$KrokiUrl = "http://localhost:8000"
)

$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $raiz "docs/diagramas"
$out  = Join-Path $src "render"
New-Item -ItemType Directory -Force -Path $out | Out-Null

$MERMAID_IMG  = "minlag/mermaid-cli"
$PLANTUML_IMG = "plantuml/plantuml"

Write-Host "Fontes:  $src"
Write-Host "Destino: $out`n"

function Invoke-Kroki {
  param([string]$Tipo, [string]$Formato, [string]$Arquivo, [string]$Saida)
  $corpo = Get-Content -Raw -Path $Arquivo
  Invoke-RestMethod -Uri "$KrokiUrl/$Tipo/$Formato" -Method Post `
    -ContentType "text/plain" -Body $corpo -OutFile $Saida
  Write-Host "  [kroki] $(Split-Path -Leaf $Saida)"
}

$mmd = @(Get-ChildItem -Path $src -Filter *.mmd)
Write-Host "== Mermaid ($($mmd.Count) arquivo(s)) =="
foreach ($f in $mmd) {
  $base = [IO.Path]::GetFileNameWithoutExtension($f.Name)
  if ($UseKroki) {
    Invoke-Kroki -Tipo "mermaid" -Formato "svg" -Arquivo $f.FullName -Saida (Join-Path $out "$base.svg")
    Invoke-Kroki -Tipo "mermaid" -Formato "pdf" -Arquivo $f.FullName -Saida (Join-Path $out "$base.pdf")
  } else {
    docker run --rm -v "${src}:/data" $MERMAID_IMG -i "/data/$($f.Name)" -o "/data/render/$base.svg" -b transparent
    docker run --rm -v "${src}:/data" $MERMAID_IMG -i "/data/$($f.Name)" -o "/data/render/$base.pdf" -b white --pdfFit
    Write-Host "  [mmdc]  $base.svg / $base.pdf"
  }
}

$puml = @(Get-ChildItem -Path $src -Filter *.puml)
Write-Host "`n== PlantUML ($($puml.Count) arquivo(s)) =="
foreach ($f in $puml) {
  $base = [IO.Path]::GetFileNameWithoutExtension($f.Name)
  if ($UseKroki) {
    Invoke-Kroki -Tipo "plantuml" -Formato "svg" -Arquivo $f.FullName -Saida (Join-Path $out "$base.svg")
    Invoke-Kroki -Tipo "plantuml" -Formato "png" -Arquivo $f.FullName -Saida (Join-Path $out "$base.png")
  } else {
    docker run --rm -v "${src}:/work" $PLANTUML_IMG -tsvg -o render "/work/$($f.Name)"
    docker run --rm -v "${src}:/work" $PLANTUML_IMG -tpng -o render "/work/$($f.Name)"
    Write-Host "  [puml]  $base.svg / $base.png"
  }
}

Write-Host "`nConcluido. Veja $out"
