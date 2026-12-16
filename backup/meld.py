"""BROS — resultaat van de nachtelijke back-up samenvatten en melden in het Planbord (1.92, script 080).
Gebruik (door bros-backup.sh): python3 meld.py STATUSBESTAND DUUR VERSIE LOGBOEKMAP MELDEN(0/1) STAP
Meldt met de login van de verwerkingscomputer (zelfde instellingen en sleutelhanger als de verwerker) via backup_meld().
Stuurt nooit geheimen of klantgegevens mee: enkel per stap ok/fout en een korte uitleg, groottes en aantallen."""
import json, os, subprocess, sys, time, urllib.request, urllib.error

VERPLICHT = ("ssd", "db", "opslag", "code", "restic")   # moeten 'ok' zijn; drive, gmail en offsite mogen nog 'uit' staan, gmail ook 'bezig'


def lees(pad):
    stappen = {}
    for regel in open(pad, encoding="utf-8", errors="replace"):
        delen = regel.rstrip("\n").split("|", 2)
        if len(delen) == 3:
            stappen[delen[0]] = {"status": delen[1], "detail": delen[2]}
    return stappen


def oordeel(stappen, enkel):
    if enkel != "alles":   # één stap op vraag: enkel die stap (en de SSD) telt
        return all(s["status"] in ("ok", "bezig") for k, s in stappen.items() if k in ("ssd", enkel))
    if any(s["status"] in ("fout", "onvolledig") for s in stappen.values()):
        return False
    return all(stappen.get(k, {}).get("status") == "ok" for k in VERPLICHT)


def geheim(dienst, account, test_env):
    if os.environ.get("BROS_TEST_GEHEIMEN"):
        return os.environ.get(test_env, "")
    r = subprocess.run(["security", "find-generic-password", "-s", dienst, "-a", account, "-w"], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ""


def http(url, body, headers, timeout=30):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers=dict(headers, **{"Content-Type": "application/json"}))
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode() or "null")


def melden(ok, info):
    if os.environ.get("BROS_MELD_URL"):
        url, anon, email = os.environ["BROS_MELD_URL"], os.environ.get("BROS_MELD_ANON", ""), os.environ.get("BROS_MELD_EMAIL", "")
    else:
        cfg = json.load(open(os.path.expanduser("~/Library/Application Support/BROS-verwerker/config.json")))
        url, anon, email = cfg["supabase_url"].rstrip("/"), cfg["supabase_anon_key"], cfg["email"]
    ww = geheim("BROS-verwerker", "supabase-wachtwoord", "BROS_G_VERWERKER_WACHTWOORD")
    if not ww:
        raise RuntimeError("wachtwoord van de verwerkingslogin niet gevonden in de sleutelhanger")
    tok = http(url + "/auth/v1/token?grant_type=password", {"email": email, "password": ww}, {"apikey": anon})["access_token"]
    ww = ""
    return http(url + "/rest/v1/rpc/backup_meld", {"p_ok": ok, "p_info": info}, {"apikey": anon, "Authorization": "Bearer " + tok})


def main():
    status, duur, versie, logmap, meld, enkel = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5] == "1", sys.argv[6]
    stappen = lees(status)
    ok = oordeel(stappen, enkel)
    info = {"versie": versie, "duur_s": duur, "stap": enkel, "stappen": stappen,
            "tijd": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
    try:
        os.makedirs(logmap, exist_ok=True)
        json.dump(dict(info, ok=ok), open(os.path.join(logmap, "laatste.json"), "w"), indent=2, ensure_ascii=False)
        with open(os.path.join(logmap, "geschiedenis.jsonl"), "a") as f:
            f.write(json.dumps(dict(info, ok=ok), ensure_ascii=False) + "\n")
    except OSError as e:
        print("logboek niet geschreven:", e)
    print(("OK" if ok else "NIET OK") + " — " + "; ".join(f"{k}: {v['status']}" for k, v in stappen.items()))
    if meld and enkel == "alles":   # een losse stap (proef) telt niet als nachtelijke back-up
        try:
            melden(ok, info)
            print("gemeld in het Planbord")
        except (urllib.error.URLError, RuntimeError, KeyError, ValueError, OSError) as e:
            detail = e.read().decode()[:200] if hasattr(e, "read") else str(e)
            print("melden in het Planbord mislukt:", detail)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
