"""m17_1 G2: the API contract is the committed snapshot backend/tests/api/openapi.json, from which the React app
generates its types (frontend: npm run gen:api). A change of an endpoint or a schema must update the snapshot in the
same commit:
    python -c "import json,sys; sys.path[:0]=['backend']; from lews.api.app import create_app; open('backend/tests/api/openapi.json','w',encoding='utf-8',newline='\n').write(json.dumps(create_app('sqlite:///none').openapi(),indent=2,sort_keys=True,ensure_ascii=False)+'\n')"
"""
import json
from pathlib import Path

from lews.api.app import create_app

SNAPSHOT = Path(__file__).with_name("openapi.json")


def test_openapi_equals_snapshot(tmp_path):
    got = create_app(f"sqlite:///{(tmp_path / 'none.sqlite').as_posix()}").openapi()
    assert json.loads(json.dumps(got)) == json.loads(SNAPSHOT.read_text(encoding="utf-8")), (
        "the API changed: regenerate backend/tests/api/openapi.json (command in this file's docstring)")
