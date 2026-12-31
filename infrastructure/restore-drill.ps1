# Local Compose only. Never restores into the source database.
$ErrorActionPreference = "Stop"
$runId = [guid]::NewGuid().ToString("N")
$target = "morrow_restore_$runId"
$archive = "/tmp/morrow-$runId.dump"
function Invoke-DatabaseTool {
    docker compose exec -T db @args
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL drill command failed" }
}
function Get-DatabaseSummary([string]$database) {
    $sql = @"
SELECT version_num FROM alembic_version;
SELECT count(*) FROM information_schema.tables WHERE table_schema='public';
SELECT count(*),COALESCE(sum(total),0) FROM orders;
SELECT count(*) FROM payments;
SELECT count(*),COALESCE(sum(amount),0) FROM refunds;
SELECT count(*) FROM invoices;
SELECT count(*),sum(available),sum(reserved) FROM inventory;
SELECT count(*) FROM inventory i WHERE i.reserved <> COALESCE((SELECT sum(qty) FROM stock_reservations r WHERE r.listing=i.listing AND r.status='held'),0);
"@
    Invoke-DatabaseTool psql -X -A -t -v ON_ERROR_STOP=1 -U market -d $database -c $sql
}
$created = $false
try {
    $before = Get-DatabaseSummary market
    Invoke-DatabaseTool pg_dump -U market -Fc -f $archive market
    Invoke-DatabaseTool createdb -U market $target
    $created = $true
    Invoke-DatabaseTool pg_restore --exit-on-error -U market -d $target $archive
    $after = Get-DatabaseSummary $target
    if (($before -join '|') -ne ($after -join '|')) { throw "Summary mismatch. Check concurrent writes and retry with a quiet source." }
    if ($after[-1] -ne "0") { throw "Reservation mismatch" }
    Write-Output "Restore verified. Revision, tables, orders, payments, refunds, invoices, inventory, reservation discrepancies"
    $after
} finally {
    if ($created -and $target -match '^morrow_restore_[0-9a-f]{32}$') {
        Invoke-DatabaseTool dropdb -U market $target
    }
    if ($archive -match '^/tmp/morrow-[0-9a-f]{32}\.dump$') {
        Invoke-DatabaseTool unlink $archive
    }
}
