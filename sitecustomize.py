"""Compatibilidade de inicialização.

O filtro de carteira da SKY agora é nativo em app.py e nos templates, com
classificação única em sky_carteira.py. Os antigos monkey patches globais de
Werkzeug, pandas e Flask foram removidos para não duplicar o seletor nem
sobrepor a regra de atraso.
"""
