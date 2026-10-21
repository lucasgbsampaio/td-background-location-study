# Registro de verificação manual

Atualizado em 20/10/2026. Os itens físicos abaixo permanecem **não executados** até que um aparelho seja conectado; este arquivo não presume resultados.

## Build

- [x] Pré-build Android gerado com Expo SDK 58.
- [x] `assembleDebug` concluído (`BUILD SUCCESSFUL`, 20/10/2026).
- [ ] Galaxy A51 reconhecido por `adb devices -l` como `device`.
- [ ] APK instalado e aplicativo aberto no Galaxy A51.

## Permissões e estado inicial

- [ ] Tela informa corretamente serviço, primeiro plano, segundo plano e executor.
- [ ] Permissão em primeiro plano é solicitada antes da permissão em segundo plano.
- [ ] Localização aproximada não libera o início; a tela exige localização precisa.
- [ ] No Android 13, a permissão de notificações é solicitada e a prontidão só fica completa após a concessão.
- [ ] Negar segundo plano impede o início e exibe orientação.
- [ ] Desligar a localização impede o início e exibe orientação.

## Ciclo normal

- [ ] Perfil Frequente registra novas amostras com o aplicativo visível.
- [ ] Perfil não pode ser trocado durante uma sessão.
- [ ] Notificação persistente aparece durante a coleta.
- [ ] Contagem aumenta após aplicativo ir ao fundo.
- [ ] Contagem aumenta após tela ficar bloqueada por 10 minutos em movimento.
- [ ] Reabrir o aplicativo recupera a mesma sessão, sem duplicata.
- [ ] Encerrar remove a notificação e fixa a contagem final.

## Exportação e exclusão

- [ ] Compartilhamento gera `location-session-<id>.csv`.
- [ ] Parser independente aceita BOM UTF-8 e ponto e vírgula.
- [ ] Cabeçalho, linhas, timestamps e campos opcionais foram conferidos.
- [ ] Cancelar a confirmação mantém os dados.
- [ ] Confirmar a exclusão remove sessão e amostras.

## Evidências a preencher

- aparelho/Android:
- commit do aplicativo:
- data e horário:
- caminho do APK: `outputs/background-location-study-debug.apk` (96 MB, `arm64-v8a`)
- SHA-256 do APK: `f4768dab5190dbfa320d15684db056d0ec964013f9fee17264ac0b00444cc948`
- arquivo CSV e SHA-256:
- resultado de cada cenário:
- falhas e capturas de tela:
- observações sobre otimização de bateria Samsung:
