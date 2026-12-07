# R25 read-only state checks (before/after the start). Creates nothing; output goes to stdout only.
SRV='.\SQLEXPRESS'
q() { MSYS_NO_PATHCONV=1 sqlcmd -S "$SRV" -E -l 10 -h -1 -W -Q "SET NOCOUNT ON; $1" | tr -d '\r'; }
cd "c:/Users/firas/Documents/AI-Project-[Alveara-Dental]"
echo "time $(date -Iseconds)"
echo "HEAD $(git rev-parse HEAD)"
echo "tree: $(git status --short | tr '\n' '|')"
inv=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt
n=$(sha256sum -c --quiet "$inv" 2>&1 | wc -l); c=$(wc -l < "$inv"); f=$(find Test-Data -type f | wc -l)
echo "Test-Data: inventory lines $c, files on disk $f, mismatches $n"
echo "residue $(q "SELECT CONCAT(SUM(CASE WHEN name LIKE 'AlveraTest[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraWalk[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraChain%' THEN 1 ELSE 0 END)) FROM sys.databases")"
echo "AlveraWalk dbs: $(q "SELECT name FROM sys.databases WHERE name LIKE 'AlveraWalk[_]%'" | tr '\n' ' ')"
echo "owner-walkthrough folder: $(ls -A /c/.alvera-data/Test-Data/Temp/owner-walkthrough 2>&1 | tr '\n' ' ')"
echo "owner db files: $(ls /c/.alvera-data/Test-Data/Database 2>/dev/null | grep '^AlveraWalk_owner_' | tr '\n' ' ') (count $(ls /c/.alvera-data/Test-Data/Database 2>/dev/null | grep -c '^AlveraWalk_owner_'))"
for p in 5072 5173; do l=$(netstat -ano | grep -E "[:.]$p\s.*LISTENING"); [ -z "$l" ] && echo "port $p FREE" || echo "port $p IN USE: $(echo $l | tr -s ' ')"; done
