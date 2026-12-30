# -*- coding: utf-8 -*-
import os
import json
import pandas as pd

SOURCE = "pos.xls"

SHEET_MAP = {
    "村级及具体点位": "village",
    "乡镇级": "township",
    "县区级": "county",
    "市级及州市": "city",
}

def cell_to_str(v):
    if v is None:
        return ""
    s = str(v).strip()
    if s.lower() == "nan":
        return ""
    if s.endswith(".0"):
        s = s[:-2]
    return s

def main():
    if not os.path.exists(SOURCE):
        raise FileNotFoundError("请把 pos.xls 放在脚本同目录")

    result = {}

    for sheet_name, key in SHEET_MAP.items():
        df = pd.read_excel(SOURCE, sheet_name=sheet_name)
        df.columns = [str(c).strip() for c in df.columns]

        rows = []
        for _, r in df.iterrows():
            rows.append({
                "region": cell_to_str(r.get("地区", "")),
                "type": cell_to_str(r.get("乐器类型", "")),
                "ethnicity": cell_to_str(r.get("民族", "")),
                "instrument": cell_to_str(r.get("乐器名称", "")),
                "performer": cell_to_str(r.get("采录对象", "")),
                "date": cell_to_str(r.get("采录时间", "")),
            })
        result[key] = rows
        print("{} -> {} 条".format(sheet_name, len(rows)))

    os.makedirs("data", exist_ok=True)
    with open(os.path.join("data", "resources.json"), "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)

    print("已生成 data/resources.json")

if __name__ == "__main__":
    main()