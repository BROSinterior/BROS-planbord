"""BROS — Gmail-archief voor de nachtelijke back-up (1.93). Zie LEESMIJ.md.
Haalt via IMAP de map "Alle berichten" ([Gmail]/All Mail, alles behalve spam en prullenbak) op naar de SSD, één .eml per
bericht (map JJJJ/MM, bestandsnaam = het vaste Gmail-berichtnummer X-GM-MSGID, dus nooit dubbel).

ALLEEN LEZEN: de map wordt geopend met EXAMINE (alleen-lezen) en berichten met BODY.PEEK opgehaald, zodat ze niet als
gelezen gemarkeerd worden. Er wordt niets verplaatst, gemarkeerd of gewist in Gmail.

Google laat per dag hooguit ±2,5 GB via IMAP downloaden; wie daarover gaat, wordt tijdelijk geblokkeerd. Daarom haalt dit
script per nacht hooguit BUDGET_MB op (standaard 1000) en gaat de volgende nacht verder waar het stopte. Een bericht dat in
Gmail gewist wordt, blijft in het archief staan (het is een archief, geen spiegel).

Gebruik: python3 gmail.py DOELMAP [BUDGET_MB]
Exitcode: 0 = alles bij · 3 = budget of daglimiet bereikt, volgende nacht verder · 1 = fout.
Laatste regel van de uitvoer = korte samenvatting (komt in het Planbord)."""
import imaplib, json, os, re, subprocess, sys, time

IMAP_HOST = "imap.gmail.com"


def geheim(account, test_env):
    if os.environ.get("BROS_TEST_GEHEIMEN"):
        return os.environ.get(test_env, "")
    r = subprocess.run(["security", "find-generic-password", "-s", "BROS-backup", "-a", account, "-w"], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ""


def verbind():
    if os.environ.get("BROS_GMAIL_TEST"):   # enkel de testomgeving: een nagemaakte mailbox (tests/t92.py)
        sys.path.insert(0, os.path.dirname(os.environ["BROS_GMAIL_TEST"]))
        import gmail_nep
        return gmail_nep.Nep(os.environ["BROS_GMAIL_TEST"])
    adres = os.environ.get("GMAIL_ADRES", "")
    ww = geheim("gmail-app-wachtwoord", "BROS_G_GMAIL_APP_WACHTWOORD")
    if not adres or not ww:
        raise RuntimeError("Gmail-adres of app-wachtwoord ontbreekt")
    m = imaplib.IMAP4_SSL(IMAP_HOST, timeout=120)
    m.login(adres, ww)
    return m


def alle_berichten(m):
    """de map met het attribuut \\All (Gmail: '[Gmail]/All Mail' of in het Nederlands '[Gmail]/Alle berichten')"""
    typ, lijst = m.list()
    for regel in lijst or []:
        s = regel.decode() if isinstance(regel, bytes) else str(regel)
        if "\\All" in s.split(")")[0]:
            naam = s.rsplit(' "/" ', 1)[-1].strip()
            return naam if naam.startswith('"') else '"' + naam + '"'
    raise RuntimeError("map 'Alle berichten' niet gevonden in Gmail")


def main():
    doel = sys.argv[1]; budget = int(float(sys.argv[2]) * 1048576) if len(sys.argv) > 2 else 1000 * 1048576
    os.makedirs(doel, exist_ok=True)
    stpad = os.path.join(doel, ".stand.json")
    st = json.load(open(stpad)) if os.path.exists(stpad) else {}
    m = verbind()
    try:
        map_ = alle_berichten(m)
        typ, d = m.select(map_, readonly=True)   # EXAMINE: alleen lezen
        if typ != "OK":
            raise RuntimeError("map niet te openen: " + str(d)[:120])
        totaal = int(d[0])
        uv = (m.response("UIDVALIDITY")[1] or [b"0"])[0]
        uv = uv.decode() if isinstance(uv, bytes) else str(uv)
        if st.get("uidvalidity") != uv:   # nieuwe nummering in Gmail: alles opnieuw nalopen (bestaande .eml blijven, geen dubbels)
            st = {"uidvalidity": uv, "laatste_uid": 0, "berichten": st.get("berichten", 0), "bytes": st.get("bytes", 0)}
        typ, d = m.uid("SEARCH", None, "UID %d:*" % (st["laatste_uid"] + 1))
        uids = sorted(int(x) for x in (d[0] or b"").split() if int(x) > st["laatste_uid"])
        binnen, opgehaald, gestopt = 0, 0, ""
        for uid in uids:
            if binnen >= budget:
                gestopt = "budget"; break
            try:
                typ, data = m.uid("FETCH", str(uid), "(X-GM-MSGID INTERNALDATE BODY.PEEK[])")
            except imaplib.IMAP4.error as e:
                if re.search(r"OVERQUOTA|bandwidth|limit", str(e), re.I):
                    gestopt = "daglimiet"; break
                raise
            if typ != "OK" or not data or not isinstance(data[0], tuple):
                st["laatste_uid"] = uid; continue   # bericht intussen weg
            kop, inhoud = data[0][0].decode(errors="replace"), data[0][1]
            mid = (re.search(r"X-GM-MSGID (\d+)", kop) or re.search(r"UID (\d+)", kop)).group(1)
            dt = re.search(r'INTERNALDATE "(\d+)-(\w+)-(\d{4})', kop)
            maanden = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
            sub = os.path.join(dt.group(3), "%02d" % (maanden.index(dt.group(2)) + 1)) if dt and dt.group(2) in maanden else "zonder-datum"
            os.makedirs(os.path.join(doel, sub), exist_ok=True)
            pad = os.path.join(doel, sub, mid + ".eml")
            if not os.path.exists(pad):
                with open(pad + ".part", "wb") as f:
                    f.write(inhoud)
                os.replace(pad + ".part", pad)
                st["berichten"] = st.get("berichten", 0) + 1; st["bytes"] = st.get("bytes", 0) + len(inhoud)
                opgehaald += 1
            binnen += len(inhoud)
            st["laatste_uid"] = uid
            if opgehaald % 200 == 0:
                json.dump(st, open(stpad, "w"))
        st["tijd"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        json.dump(st, open(stpad, "w"))
    finally:
        try:
            m.logout()
        except Exception:
            pass
    pct = min(100, round(100 * st.get("berichten", 0) / totaal)) if totaal else 100
    samen = "%d nieuw (%.0f MB); archief %d van %d berichten (%d %%), %.1f GB" % (opgehaald, binnen / 1048576, st.get("berichten", 0), totaal, pct, st.get("bytes", 0) / 1073741824)
    if gestopt:
        print(("eerste kopie bezig — " if pct < 100 else "") + samen + (" — Google-daglimiet bereikt, morgen verder" if gestopt == "daglimiet" else " — nachtbudget op, morgen verder"))
        sys.exit(3)
    print(samen)
    sys.exit(0)


if __name__ == "__main__":
    try:
        main()
    except (imaplib.IMAP4.error, OSError, RuntimeError) as e:
        print("Gmail: " + str(e)[:200])
        sys.exit(1)
