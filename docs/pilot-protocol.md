# Protocolo do piloto experimental

## 1. Objetivo

Verificar se o protótipo mantém a coleta em primeiro plano, em segundo plano e com a tela bloqueada, e produzir dados iniciais para comparar continuidade, intervalo real e variação de bateria entre os perfis Frequente, Moderado e Econômico.

O piloto valida o procedimento; ele não deve ser tratado como evidência conclusiva. Nenhum resultado deve ser inventado, corrigido manualmente ou descartado sem registro.

## 2. Equipamento inicial

- aparelho principal: Samsung Galaxy A51;
- sistema: Android 13/API 33;
- aplicativo: pacote `br.edu.pucminas.backgroundlocationstudy`;
- localização: ativada, com precisão do Google registrada como ligada ou desligada;
- conectividade: registrar Wi-Fi e dados móveis, sem exigir rede para o aplicativo;
- economia de energia: desativada, salvo em ensaio específico;
- otimização de bateria do aplicativo: registrar a configuração usada;
- carga inicial recomendada: pelo menos 60%.

Registrar também versão do aplicativo/commit, data, horário, clima, tipo de deslocamento, posição do aparelho e interrupções conhecidas.

## 3. Percurso e ordem

Escolher um percurso externo seguro, repetível e com duração de 15 minutos, incluindo pontos de início e término claramente identificáveis. Percorrer o mesmo trajeto, no mesmo modo de deslocamento e aproximadamente no mesmo horário para reduzir variáveis externas.

Usar ordem balanceada entre dias quando houver repetições. Para o primeiro piloto:

1. Frequente — 15 minutos;
2. pausa de 10 minutos, aplicativo sem coleta;
3. Moderado — 15 minutos;
4. pausa de 10 minutos;
5. Econômico — 15 minutos.

Em repetições posteriores, rotacionar a ordem dos perfis. Anotar a porcentagem de bateria no início e no fim de cada sessão; não carregar o aparelho durante uma execução.

## 4. Preparação de cada sessão

1. Conferir data/hora automática, GPS e carga.
2. Fechar sessões anteriores e confirmar que o perfil desejado aparece selecionado.
3. Registrar carga inicial, configuração de economia de energia, clima e observações.
4. Iniciar a sessão ainda com o aplicativo visível e aguardar pelo menos duas amostras no perfil Frequente ou Moderado; no Econômico, aguardar até dois minutos.
5. Colocar o aplicativo em segundo plano, bloquear a tela e iniciar o percurso.

Não alterar o perfil, permissões ou serviços durante a execução normal.

## 5. Encerramento e arquivos

1. Ao fim do percurso, desbloquear o aparelho e reabrir o aplicativo.
2. Anotar se a sessão foi recuperada, a contagem exibida e qualquer mensagem de erro.
3. Encerrar a coleta e registrar a carga final.
4. Exportar o CSV sem abrir ou regravar o arquivo em uma planilha.
5. Nomear a cópia externa como `AAAA-MM-DD_A51_<perfil>_r<repeticao>.csv`.
6. Preservar o arquivo original e calcular um hash SHA-256 antes da análise.

Execuções com falha são mantidas e rotuladas com o motivo (`permissao`, `servico`, `processo`, `usuario`, `desconhecido`). Elas não podem ser silenciosamente removidas do conjunto.

## 6. Ensaios de robustez separados

Executar fora das sessões comparativas:

- negar a permissão em segundo plano e confirmar que o início é bloqueado;
- desligar o serviço de localização e confirmar orientação ao usuário;
- iniciar uma sessão, encerrar o processo pela lista de recentes e reabrir;
- manter uma sessão com tela bloqueada por pelo menos 10 minutos em movimento;
- encerrar uma sessão sem amostras e confirmar CSV apenas com cabeçalho;
- exportar uma sessão e verificar que a exclusão local só ocorre após confirmação.

Não misturar esses ensaios com as execuções destinadas à comparação entre perfis.

## 7. Validação independente do CSV

Para cada arquivo, verificar:

- UTF-8 com BOM aceito e delimitador ponto e vírgula;
- cabeçalho fixo e número de colunas constante;
- timestamps ISO-8601 em ordem não decrescente;
- latitude em `[-90, 90]` e longitude em `[-180, 180]`;
- campos opcionais vazios aceitos;
- número de linhas de dados igual à contagem registrada ao encerrar;
- `interval_since_previous_ms` coerente com timestamps consecutivos;
- identificador e perfil constantes dentro da sessão.

## 8. Métricas preliminares

Relatar por sessão: duração, número de amostras, mediana e percentis 25/75 do intervalo observado, maior lacuna, proporção de intervalos até duas vezes o alvo, variação percentual de bateria e ocorrências de erro. Comparações entre marcas só devem ocorrer quando o protocolo e a versão do aplicativo forem iguais.

Dados de localização são sensíveis: não publicar coordenadas brutas nem mapas do percurso sem anonimização e consentimento. Para o artigo preliminar, preferir estatísticas agregadas.
