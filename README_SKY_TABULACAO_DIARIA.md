# SKY - carga diária de tabulações

O painel continua lendo assistpay.gestor_negocio_tabulacoes_ada. A nova carga é gravada como Quantidade, com TMA, Total_Classificacao e Representatividade no payload JSON. Não há alteração de DDL nem perda de histórico de outras datas.

No ETL_Cockpit local, copie sky_tabulacao_daily.py para a pasta do script. Depois de executar a nova consulta SQL Server (Data, DispositionId, Description, Classificado, Quantidade, TMA, Total_Classificacao, Representatividade), substitua somente o carregador antigo de tabulações por:

```python
from sky_tabulacao_daily import carregar_tabulacao_diaria
# cursor_sql já executou a nova consulta; con_neon é a conexão psycopg.
with con_neon.transaction():
    quantidade = carregar_tabulacao_diaria(con_neon, cursor_sql)
```

O helper faz upsert idempotente por data e disposition_id. Se houver exclusão de tabulações na origem em uma recarga, será necessário reconciliar chaves que deixaram de existir. Não execute o carregador horário antigo para a mesma data. Se precisar manter hora a hora, envie também uma fonte horária separada.

O TMA é consolidado ponderando pelos volumes com duração válida; se o SQL calcula TMA usando uma quantidade diferente da coluna Quantidade, inclua o denominador real na origem. Valores ausentes (::) são nulos. O percentual consolidado é recalculado pelos volumes, não por média simples dos percentuais enviados.
