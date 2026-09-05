<#
.SYNOPSIS
  Cria o banco desta instância da loja, aplica as migrations e semeia o catálogo.

.DESCRIPTION
  Faz, em uma passada só:
    1. cria o schema MySQL e um usuário dedicado à aplicação (nunca root);
    2. grava DATABASE_URL em backend/.env e gera os segredos de JWT, se ainda
       estiverem com o valor de exemplo;
    3. roda `prisma migrate deploy`;
    4. roda o seed, que publica as fotos de catalogo/ e cadastra os produtos.

  A senha do root é usada apenas para criar o banco e o usuário — ela não é
  gravada em lugar nenhum. A senha do usuário da aplicação é sorteada e vai
  só para o .env.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\preparar-banco.ps1

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\preparar-banco.ps1 -NomeBanco loja_visil -AdminEmail eu@visil.com.br
#>
[CmdletBinding()]
param(
  [string]$NomeBanco = 'loja_dev',
  [string]$UsuarioApp = 'loja_app',
  [string]$NomeLoja = 'Visil Store',
  [string]$AdminNome = 'Administrador',
  [string]$AdminEmail = 'admin@loja.local',
  [string]$AdminSenha = 'admin12345',
  [string]$MysqlBin = '',
  # Recria o banco do zero, descartando tudo o que estiver nele.
  [switch]$Recriar
)

$ErrorActionPreference = 'Stop'
$Raiz = Split-Path -Parent $PSScriptRoot

function Escrever($texto) { Write-Host "==> $texto" -ForegroundColor Cyan }

# --- 1. Localiza o cliente mysql ---------------------------------------------
if (-not $MysqlBin) {
  $candidatos = @()
  $candidatos += (Get-Command mysql.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
  $candidatos += Get-ChildItem 'C:\Program Files\MySQL\MySQL Server *\bin\mysql.exe' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
  $candidatos += 'C:\xampp\mysql\bin\mysql.exe'
  $MysqlBin = $candidatos | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}
if (-not $MysqlBin) {
  throw "mysql.exe não encontrado. Informe o caminho com -MysqlBin 'C:\caminho\mysql.exe'."
}
Escrever "Usando $MysqlBin"

# --- 2. Senha do root --------------------------------------------------------
$senhaSegura = Read-Host -Prompt "Senha do usuário root do MySQL" -AsSecureString
$senhaRoot = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
  [Runtime.InteropServices.Marshal]::SecureStringToBSTR($senhaSegura)
)

# Senha do usuário da aplicação: aleatória a cada execução.
$bytes = New-Object byte[] 18
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$senhaApp = ([Convert]::ToBase64String($bytes)) -replace '[+/=]', 'x'

# A senha do root vai por arquivo de opções, não pela linha de comando —
# assim ela não aparece na lista de processos.
$arquivoOpcoes = Join-Path $env:TEMP ("mysql-" + [guid]::NewGuid().ToString('N') + ".cnf")
$sqlTemp = Join-Path $env:TEMP ("mysql-" + [guid]::NewGuid().ToString('N') + ".sql")

try {
  "[client]`nuser=root`npassword=""$senhaRoot""" | Out-File $arquivoOpcoes -Encoding ascii

  $sql = @()
  if ($Recriar) {
    Write-Host "AVISO: -Recriar apaga o banco '$NomeBanco' inteiro." -ForegroundColor Yellow
    $confirma = Read-Host "Digite o nome do banco para confirmar"
    if ($confirma -ne $NomeBanco) { throw 'Confirmação não conferiu. Nada foi alterado.' }
    $sql += "DROP DATABASE IF EXISTS ``$NomeBanco``;"
  }
  $sql += "CREATE DATABASE IF NOT EXISTS ``$NomeBanco`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  $sql += "CREATE USER IF NOT EXISTS '$UsuarioApp'@'localhost' IDENTIFIED BY '$senhaApp';"
  $sql += "ALTER USER '$UsuarioApp'@'localhost' IDENTIFIED BY '$senhaApp';"
  $sql += "GRANT ALL PRIVILEGES ON ``$NomeBanco``.* TO '$UsuarioApp'@'localhost';"
  $sql += "FLUSH PRIVILEGES;"

  Escrever "Criando banco '$NomeBanco' e usuário '$UsuarioApp'"
  ($sql -join "`n") | Out-File $sqlTemp -Encoding utf8
  & $MysqlBin "--defaults-extra-file=$arquivoOpcoes" -e "source $($sqlTemp -replace '\\','/')"
  if ($LASTEXITCODE -ne 0) { throw "O MySQL recusou os comandos (código $LASTEXITCODE). Confira a senha do root." }
}
finally {
  Remove-Item $arquivoOpcoes, $sqlTemp -ErrorAction SilentlyContinue
  $senhaRoot = $null
}

# --- 3. Atualiza backend/.env ------------------------------------------------
Escrever 'Gravando DATABASE_URL e segredos em backend/.env'
$envPath = Join-Path $Raiz 'backend\.env'
if (-not (Test-Path $envPath)) {
  Copy-Item (Join-Path $Raiz 'backend\.env.example') $envPath
}

function Segredo {
  $b = New-Object byte[] 48
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return ([Convert]::ToBase64String($b)) -replace '[+/=]', 'x'
}

function DefinirChave([string[]]$linhas, [string]$chave, [string]$valor) {
  $nova = "$chave=""$valor"""
  $indice = -1
  for ($i = 0; $i -lt $linhas.Count; $i++) {
    if ($linhas[$i] -like "$chave=*") { $indice = $i; break }
  }
  if ($indice -ge 0) { $linhas[$indice] = $nova } else { $linhas += $nova }
  return $linhas
}

$linhas = @(Get-Content $envPath)
$linhas = DefinirChave $linhas 'DATABASE_URL' "mysql://${UsuarioApp}:${senhaApp}@localhost:3306/${NomeBanco}"

# Só troca os segredos que ainda estão com o valor de exemplo.
foreach ($chave in @('JWT_SECRET', 'JWT_REFRESH_SECRET')) {
  $atual = $linhas | Where-Object { $_ -like "$chave=*" } | Select-Object -First 1
  if (-not $atual -or $atual -match 'troque-por') {
    $linhas = DefinirChave $linhas $chave (Segredo)
    Write-Host "    $chave gerado"
  }
}
Set-Content -Path $envPath -Value $linhas -Encoding utf8
Write-Host "    DATABASE_URL -> mysql://${UsuarioApp}:***@localhost:3306/${NomeBanco}"

# --- 4. Migrations e seed ----------------------------------------------------
Push-Location (Join-Path $Raiz 'backend')
try {
  if (-not (Test-Path 'node_modules')) {
    Escrever 'Instalando dependências do backend'
    npm install
    if ($LASTEXITCODE -ne 0) { throw 'npm install falhou.' }
  }

  Escrever 'Aplicando migrations'
  npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw 'prisma migrate deploy falhou.' }

  Escrever 'Semeando loja, catálogo e banners'
  $env:NOME_LOJA = $NomeLoja
  $env:ADMIN_NOME = $AdminNome
  $env:ADMIN_EMAIL = $AdminEmail
  $env:ADMIN_SENHA = $AdminSenha
  npx tsx prisma/seed.ts
  if ($LASTEXITCODE -ne 0) { throw 'O seed falhou.' }
}
finally {
  Pop-Location
  Remove-Item Env:\NOME_LOJA, Env:\ADMIN_NOME, Env:\ADMIN_EMAIL, Env:\ADMIN_SENHA -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host 'Pronto. Reinicie o backend para ele reconectar com o novo DATABASE_URL.' -ForegroundColor Green
Write-Host "  Loja:   http://localhost:5173"
Write-Host "  Painel: http://localhost:5173/admin/login"
Write-Host "  usuário: $AdminEmail"
Write-Host "  senha:   $AdminSenha"
