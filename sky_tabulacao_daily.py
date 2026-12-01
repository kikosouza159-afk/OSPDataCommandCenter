"""Daily SKY tabulation ETL adapter and weighted TMA aggregation."""
import json
from datetime import date, datetime
from decimal import Decimal


def carregar_tabulacao_diaria(con, cursor_sql):
    """Pass an executed SQL Server cursor with the eight daily columns.
    con is a psycopg connection; caller controls the transaction/commit.
    Call instead of the old tabulation loader, not in addition to it.
    """
    cols = [c[0].casefold() for c in cursor_sql.description]
    required = {"data", "dispositionid", "description", "classificado",
                "quantidade", "tma", "total_classificacao", "representatividade"}
    if not required.issubset(cols):
        raise ValueError("Colunas ausentes: " + ", ".join(sorted(required-set(cols))))
    rows = []
    keys = set()
    for raw in cursor_sql:
        r = dict(zip(cols, raw))
        d = r["data"]
        if isinstance(d, datetime):
            d = d.date()
        elif not isinstance(d, date):
            d = date.fromisoformat(str(d)[:10])
        disp = int(r["dispositionid"])
        qtd = int(r["quantidade"])
        if qtd < 0 or (d, disp) in keys:
            raise ValueError("Quantidade negativa ou chave duplicada: " + str((d, disp)))
        keys.add((d, disp))
        tma = str(r["tma"]).strip() if r["tma"] is not None else None
        if tma in ("", "::"):
            tma = None
        payload = {"Data": d.isoformat(), "DispositionId": disp,
                   "Description": r["description"], "Classificado": r["classificado"],
                   "Quantidade": qtd, "TMA": tma,
                   "Total_Classificacao": int(r["total_classificacao"]),
                   "Representatividade": float(r["representatividade"])}
        rows.append((d, disp, r["description"], r["classificado"], str(qtd),
                     json.dumps(payload, ensure_ascii=False)))
    if not rows:
        return 0
    # A carga nova é uma fotografia completa dos dias retornados.
    # A tabela histórica não é apagada; atualiza apenas as chaves retornadas.
    with con.cursor() as cur:
        cur.executemany("""
            INSERT INTO assistpay.gestor_negocio_tabulacoes_ada
              (ordem_visao, visao, data, disposition_id, description, classificado, total, payload)
            VALUES (1, 'Quantidade', %s, %s, %s, %s, %s, %s::jsonb)
            ON CONFLICT (data, disposition_id, visao) DO UPDATE SET
              description=EXCLUDED.description, classificado=EXCLUDED.classificado,
              total=EXCLUDED.total, payload=EXCLUDED.payload, loaded_at=now(),
              h08=NULL,h09=NULL,h10=NULL,h11=NULL,h12=NULL,h13=NULL,h14=NULL,
              h15=NULL,h16=NULL,h17=NULL,h18=NULL,h19=NULL,h20=NULL
        """, rows)
    return len(rows)


def construir_tma(filtrado, mes_ref, mes_referencia):
    """TMA em segundos, ponderado por quantidade onde há duração válida."""
    import pandas as pd
    def preparar(df):
        df = df.copy()
        df["seg"] = pd.to_timedelta(df["TMA"].astype(str), errors="coerce").dt.total_seconds()
        df = df[df["seg"].notna() & (df["seg"] >= 0) & (df["Total"] > 0)].copy()
        df["tempo"] = df["seg"] * df["Total"]
        return df
    atual, mes = preparar(filtrado), preparar(mes_ref)
    def media(df):
        qtd = df["Total"].sum()
        return round(float(df["tempo"].sum()/qtd), 4) if qtd > 0 else None
    def grupo(df, disp):
        return df[df["DispositionId"].astype(str) == disp]
    def label(desc):
        import re
        if desc == "NoDisposition":
            return "Sem tabulação"
        return re.sub(r"\\s+", " ", re.sub(r"^ADA[_\\s-]*", "", desc, flags=re.I).replace("_", " ")).strip()
    def etapas(df):
        return [(str(d), str(g["Description"].iloc[-1])) for d,g in df.groupby("DispositionId", sort=False)]
    graficos, evolucao = [], []
    dias = sorted(mes_ref["Data"].dropna().unique())
    ordem = ["Contato", "CPC", "Acordo", "Outros", "Discado"]
    classes = list(atual["Classificado"].unique())
    classes = [c for c in ordem if c in classes]+sorted(c for c in classes if c not in ordem)
    for c in classes:
        a, m = atual[atual["Classificado"]==c], mes[mes["Classificado"]==c]
        cards = [{"id": d, "label": label(desc), "descricao": desc,
                  "percentual": media(grupo(a,d)), "media_mes": media(grupo(m,d))}
                 for d,desc in etapas(a)]
        cards.sort(key=lambda e: (-e["percentual"],e["label"]))
        graficos.append({"classificacao":c,"etapas":cards,"mes_referencia":mes_referencia})
        heat = []
        for d,desc in etapas(m):
            dm = grupo(m,d)
            heat.append({"id":d,"label":label(desc),"descricao":desc,"media":media(dm),
                         "valores":[media(dm[dm["Data"]==dia]) for dia in dias]})
        heat.sort(key=lambda e:(-(e["media"] or 0),e["label"]))
        if heat:
            evolucao.append({"classificacao":c,"dias":[pd.Timestamp(d).strftime("%d/%m") for d in dias],"etapas":heat})
    return graficos,evolucao
