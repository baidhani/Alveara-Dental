# read-only state checks for R25 (before/after); creates nothing outside the given output file
cd "c:/Users/firas/Documents/AI-Project-[Alveara-Dental]"
echo "time $(date -Iseconds)"
echo "HEAD $(git rev-parse HEAD)"
echo "tree: $(git status --short | tr '\n' '|')"
n=$(sha256sum -c --quiet docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt 2>&1 | wc -l); c=$(wc -l < docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt); f=$(find Test-Data -type f | wc -l)
echo "Test-Data: inventory lines $c, files on disk $f, mismatches $n"
echo "residue $(sqlcmd -S .\SQLEXPRESS -E -h -1 -W -Q "SET NOCOUNT ON; SELECT CONCAT(SUM(CASE WHEN name LIKE 'AlveraTest[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraWalk[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraChain%' THEN 1 ELSE 0 END)) FROM sys.databases" | tr -d '\r')"
echo "AlveraWalk dbs: $(sqlcmd -S .\SQLEXPRESS -E -h -1 -W -Q "SET NOCOUNT ON; SELECT name FROM sys.databases WHERE name LIKE 'AlveraWalk[_]%'" | tr -d '\r' | tr '\n' ' ')"
echo "owner-walkthrough folder: $(ls -A /c/.alvera-data/Test-Data/Temp/owner-walkthrough 2>&1 | tr '\n' ' ')"
echo "owner db files: $(ls /c/.alvera-data/Test-Data/Database 2>/dev/null | grep -c '^AlveraWalk_owner_')"
for p in 5072 5173; do l=$(netstat -ano | grep -E "[:.]$p\s.*LISTENING"); [ -z "$l" ] && echo "port $p FREE" || echo "port $p IN USE: $(echo $l | tr -s ' ')"; done
