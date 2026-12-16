"""Nagemaakte Gmail-mailbox voor tests/t92.py (backup/gmail.py). Enkel verzonnen testgegevens.
Leest een json {"berichten": [{"uid", "msgid", "datum": "01-Dec-2026", "tekst"}], "uidvalidity", "overquota_na"} en
schrijft elke IMAP-opdracht in <json>.log, zodat de test kan nagaan dat er enkel gelezen werd."""
import imaplib, json


class Nep:
    def __init__(self, pad):
        self.pad = pad; self.d = json.load(open(pad)); self.fetches = 0; self.log("LOGIN")

    def log(self, s):
        open(self.pad + ".log", "a").write(s + "\n")

    def list(self):
        self.log("LIST")
        return "OK", [b'(\\HasNoChildren) "/" "INBOX"', b'(\\All \\HasNoChildren) "/" "[Gmail]/Alle berichten"', b'(\\HasNoChildren \\Trash) "/" "[Gmail]/Prullenbak"']

    def select(self, naam, readonly=False):
        self.log("SELECT %s readonly=%s" % (naam, readonly))
        return "OK", [str(len(self.d["berichten"])).encode()]

    def response(self, code):
        return code, [str(self.d.get("uidvalidity", 1)).encode()]

    def uid(self, cmd, *a):
        self.log("UID %s %s" % (cmd, " ".join(str(x) for x in a if x is not None)))
        if cmd == "SEARCH":
            van = int(a[1].split()[1].split(":")[0])
            l = [b["uid"] for b in self.d["berichten"] if b["uid"] >= van] or [self.d["berichten"][-1]["uid"]]
            return "OK", [" ".join(str(u) for u in l).encode()]
        if cmd == "FETCH":
            self.fetches += 1
            if self.d.get("overquota_na") is not None and self.fetches > self.d["overquota_na"]:
                raise imaplib.IMAP4.error("[OVERQUOTA] Account exceeded bandwidth limits")
            b = next((x for x in self.d["berichten"] if x["uid"] == int(a[0])), None)
            if not b:
                return "OK", [None]
            tekst = b["tekst"].encode()
            kop = ('%d (X-GM-MSGID %s INTERNALDATE "%s 10:00:00 +0100" UID %d BODY[] {%d}' % (b["uid"], b["msgid"], b["datum"], b["uid"], len(tekst))).encode()
            return "OK", [(kop, tekst), b")"]
        raise imaplib.IMAP4.error("niet toegelaten in de test: " + cmd)

    def logout(self):
        self.log("LOGOUT")
