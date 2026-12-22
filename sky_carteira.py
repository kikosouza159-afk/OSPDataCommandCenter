"""Regra única de carteira da SKY/AssistPay para todas as visões."""

import re
import unicodedata


LIMITE_PRE_CHURN = 60


def classificar_faixa_funil(valor):
    """Pré-Churn: 0 a 60 dias. Churn: 61 dias ou mais.

    Aceita as faixas da origem (por exemplo, C.61 a 90 Dias e
    E.Acima de 120 Dias), valores individuais e faixas abertas.
    Faixas sem informação ou que cruzam o limite não podem ser atribuídas
    a uma carteira sem o detalhe dos clientes.
    """
    if valor is None:
        return ""
    texto = unicodedata.normalize("NFKD", str(valor).strip().lower())
    texto = "".join(ch for ch in texto if not unicodedata.combining(ch))
    texto = re.sub(r"^[a-z]\s*[.)]\s*", "", texto)

    # Valores numéricos individuais, inclusive inteiros vindos como float.
    individual = re.fullmatch(r"(-?\d+)(?:[.,]0+)?(?:\s*dias?)?", texto)
    if individual:
        dias = int(individual.group(1))
        if dias < 0:
            return ""
        return "pre_churn" if dias <= LIMITE_PRE_CHURN else "churn"

    numeros = [int(n) for n in re.findall(r"\d+", texto)]
    if not numeros:
        return ""

    # Limite inferior exclusivo ou inclusivo em faixas abertas.
    if "acima" in texto or "maior que" in texto or (">" in texto and ">=" not in texto):
        return "churn" if min(numeros) >= LIMITE_PRE_CHURN else ""
    if any(s in texto for s in (">=", "≥", "+", "a partir", "ou mais", "ou superior")):
        return "churn" if min(numeros) > LIMITE_PRE_CHURN else ""

    # Faixas com somente limite superior começam em zero.
    if any(s in texto for s in ("ate", "≤", "<")):
        limite = max(numeros)
        if "<" in texto and "<=" not in texto:
            limite -= 1
        return "pre_churn" if 0 <= limite <= LIMITE_PRE_CHURN else ""

    # Uma faixa fechada pertence à carteira apenas se estiver inteira nela.
    if max(numeros) <= LIMITE_PRE_CHURN:
        return "pre_churn"
    if min(numeros) > LIMITE_PRE_CHURN:
        return "churn"
    return ""
