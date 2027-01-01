"""Regression checks for failed, incomplete and private snapshots."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

SCRIPT = Path(__file__).with_name("site_snapshot.py")


class SnapshotTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.repo = self.root/"repo"
        self.repo.mkdir()
        self.git("init", "-q")
        (self.repo/"tracked.txt").write_bytes(b"committed\n")
        self.dist, self.private, self.out = (self.root/p for p in ("dist","operator","backup"))
        self.private.mkdir()
        (self.private/"域名.txt").write_text("fixture only\n", encoding="utf-8")
        for name in ("index.html","app/viewer/index.html","_headers","_redirects","_routes.json"):
            file = self.dist/name
            file.parent.mkdir(exist_ok=True, parents=True)
            file.write_text("static\n", encoding="utf-8")
        self.probe = self.dist/"__deploy_probe.txt"
        self.library = self.repo/"packages/3dss-content/library"
        self.index = self.dist/"_data/library/library_index.json"
        self.item = self.add_work("260101AB", {"published": True})
        self.current = self.dist/self.item["model_url"][1:]
        self.legacy = self.dist/self.item["legacy_model_url"][1:]
        self.git("add", "tracked.txt", "packages")
        self.commit()
        (self.repo/"tracked.txt").write_bytes(b"uncommitted\n")

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.repo), *args], text=True).strip()

    def commit(self):
        self.git("-c", "user.name=Snapshot test", "-c", "user.email=test@example.invalid",
                 "commit", "-qm", "fixture")
        self.head = self.git("rev-parse", "HEAD")
        self.probe.write_text(json.dumps({"sha": self.head[:7], "node": "test"}), encoding="utf-8")

    def add_work(self, work, meta):
        source = self.library/work
        source.mkdir(parents=True)
        (source/"_meta.json").write_text(json.dumps(meta), encoding="utf-8")
        model = source/"model.3dss.json"
        model.write_bytes(b'{"points":[1]}')
        item = {"id": work, "hidden": meta.get("hidden", False),
                "model_url": f"/_data/library/{work}/model.3dss.json",
                "legacy_model_url": f"/3dss/library/{work}/model.3dss.json"}
        for key in ("model_url", "legacy_model_url"):
            path = self.dist/item[key][1:]
            path.parent.mkdir(parents=True)
            shutil.copyfile(model, path)
        if meta["published"]:
            items = json.loads(self.index.read_bytes())["items"] if self.index.exists() else []
            self.index.write_text(json.dumps({"items": items + [item]}), encoding="utf-8")
        return item

    def invoke(self, *args, ok=True):
        result = subprocess.run([sys.executable,str(SCRIPT),*map(str,args)],cwd=self.repo,capture_output=True,text=True)
        self.assertEqual(result.returncode==0,ok,result.stdout+result.stderr)
        return result.stderr

    def pack(self, **kwargs):
        return self.invoke("create","--revision",self.head,"--dist",self.dist,
                           "--operator",self.private,"--output",self.out,**kwargs)

    def test_portable_snapshot(self):
        self.pack()
        self.assertIn("already exists", self.pack(ok=False))
        shutil.rmtree(self.repo/".git")
        shutil.rmtree(self.dist)
        shutil.rmtree(self.private)
        self.invoke("verify", self.out)
        self.assertEqual((self.out/"operator/域名.txt").read_text(encoding="utf-8"), "fixture only\n")
        self.assertFalse((self.out/"site/域名.txt").exists())
        with ZipFile(self.out/"source.zip") as z:
            self.assertEqual(z.read("tracked.txt"),b"committed\n")

    def test_create_from_site_and_restore_without_checkout(self):
        # The workflow starts inside apps/site. Include a name sorting before
        # the apps/ directory, an executable and an uncommitted model change.
        site = self.repo/"apps/site"
        site.mkdir(parents=True)
        (site/"entry").write_bytes(b"app")
        (self.repo/"apps.txt").write_bytes(b"readme")
        self.git("add", "apps.txt", "apps/site/entry")
        self.git("update-index", "--chmod=+x", "apps/site/entry")
        self.commit()
        (self.library/"260101AB/model.3dss.json").write_bytes(b"uncommitted")
        subprocess.check_call([sys.executable, str(SCRIPT), "create", "--dist", str(self.dist),
                               "--output", str(self.out)], cwd=site)
        with ZipFile(self.out/"source.zip") as z:
            self.assertEqual(z.read("tracked.txt"), b"committed\n")
            self.assertEqual(z.read("apps/site/entry"), b"app")
            self.assertEqual(z.read("packages/3dss-content/library/260101AB/model.3dss.json"),
                             self.current.read_bytes())
        restored = self.root/"restored"
        self.out.rename(restored)
        shutil.rmtree(self.repo)
        shutil.rmtree(self.dist)
        subprocess.check_call([sys.executable, "-I", "-S", "site_snapshot.py", "verify", "."],
                              cwd=restored)

    def test_export_ignore_must_not_drop_tracked_source(self):
        (self.repo/".gitattributes").write_text("tracked.txt export-ignore\n", encoding="utf-8")
        self.git("add", ".gitattributes")
        self.commit()
        self.assertIn("Git tree", self.pack(ok=False))
        self.assertFalse(self.out.exists())

    def test_portable_check_rejects_partial_archive_with_correct_comment(self):
        self.pack()
        archive = self.out/"source.zip"
        self.git("archive", "--format=zip", "--output=" + str(archive), self.head, "packages")
        # Even a matching outer inventory and commit comment cannot prove completeness.
        manifest = self.out/"snapshot.json"
        data = json.loads(manifest.read_bytes())
        data["files"]["source.zip"] = {"bytes": archive.stat().st_size,
                                       "sha256": hashlib.sha256(archive.read_bytes()).hexdigest()}
        manifest.write_text(json.dumps(data), encoding="utf-8")
        shutil.rmtree(self.repo/".git")
        self.assertIn("Git tree", self.invoke("verify", self.out, ok=False))

    def test_preexisting_model_damage(self):
        for model in (self.current, self.legacy):
            original = model.read_bytes()
            for damage in ("modify", "missing"):
                with self.subTest(path=model, damage=damage):
                    if damage == "modify":
                        model.write_bytes(original.replace(b"1", b"2"))
                    else:
                        model.unlink()
                    self.assertIn("260101AB", self.pack(ok=False))
                    self.assertFalse(self.out.exists())
                    model.write_bytes(original)

    def test_index_cannot_define_its_own_expected_set(self):
        item = self.item
        for items in (None, [], [item, item], [dict(item, hidden=0)], [dict(item, id="260101ZZ")],
                      [dict(item, hidden=True)], [dict(item, legacy_model_url=item["model_url"])]):
            with self.subTest(items=items):
                self.index.write_text(json.dumps({"items": items}), encoding="utf-8")
                self.assertIn("Library index", self.pack(ok=False))
                self.assertFalse(self.out.exists())
        self.index.write_text('{"items":[]}', encoding="utf-8")
        self.current.unlink()
        self.legacy.unlink()
        self.pack(ok=False)
        self.assertFalse(self.out.exists())

    def test_publication_flags_and_new_work(self):
        self.add_work("27010201", {"hidden": True, "published": True})
        self.add_work("27010202", {"published": False})
        self.git("add", "packages")
        self.commit()
        self.pack()

    def test_tampering(self):
        self.pack()
        target=self.out/"site/index.html"
        for change in ("change","delete","add"):
            with self.subTest(change=change):
                if change=="change": target.write_text("changed",encoding="utf-8")
                elif change=="delete": target.unlink()
                else: (self.out/"site/unexpected").write_text("extra",encoding="utf-8")
                self.assertIn("inventory differs",self.invoke("verify",self.out,ok=False))
                target.write_text("static\n",encoding="utf-8")

    def test_reject_mismatched_site(self):
        self.probe.write_text('{"sha":"deadbee"}',encoding="utf-8")
        self.assertIn("does not match",self.pack(ok=False))
        self.assertFalse(self.out.exists())

    def test_private_link_not_followed(self):
        try: (self.private/"unexpected").symlink_to(self.repo/"tracked.txt")
        except OSError as exc: self.skipTest(str(exc))
        self.assertIn("Linked snapshot input",self.pack(ok=False))
        self.assertFalse(self.out.exists())

if __name__=="__main__":
    unittest.main()
