"""Regressão da classificação de carteira SKY/AssistPay."""
import unittest

from sky_carteira import classificar_faixa_funil


class CarteiraSkyTests(unittest.TestCase):
    def test_pre_churn_inclui_limite_60(self):
        for faixa in (0, 30, 60, 60.0, "A.0 a 30 Dias", "B.31 a 60 Dias", "Até 60 dias"):
            with self.subTest(faixa=faixa):
                self.assertEqual(classificar_faixa_funil(faixa), "pre_churn")

    def test_churn_inclui_faixa_61_a_90(self):
        for faixa in (61, 90, 61.0, "C.61 a 90 Dias", "D.91 a 120 Dias",
                      "E.Acima de 120 Dias", "Acima de 60 dias", "61+", ">=61", "61 ou mais"):
            with self.subTest(faixa=faixa):
                self.assertEqual(classificar_faixa_funil(faixa), "churn")

    def test_sem_faixa_ou_faixas_mistas_nao_sao_classificadas(self):
        for faixa in (None, "", "Sem faixa", "nan", -1, "31 a 90 dias", "Até 90 dias", "Acima de 30 dias"):
            with self.subTest(faixa=faixa):
                self.assertEqual(classificar_faixa_funil(faixa), "")


if __name__ == "__main__":
    unittest.main()
