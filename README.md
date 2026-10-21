# Estudo de localização em segundo plano

Protótipo Android, em React Native/Expo, para comparar três estratégias de amostragem de localização em segundo plano. Cada execução cria uma sessão local, registra coordenadas e estado da bateria em SQLite e permite exportar os dados deliberadamente como CSV.

## Perfis experimentais

| Perfil | Intervalo solicitado | Distância solicitada | Precisão Expo |
|---|---:|---:|---|
| Frequente | 5 s | 0 m | alta |
| Moderado | 15 s | 10 m | balanceada |
| Econômico | 60 s | 50 m | balanceada |

Esses valores são parâmetros do piloto. O Android pode agrupar ou atrasar atualizações; por isso o CSV contém o horário real e o intervalo observado entre amostras.

## Requisitos

- Node.js e npm;
- Android SDK e Java compatíveis com o Expo SDK 58;
- Android 13/API 33 para o piloto principal;
- aparelho com opções do desenvolvedor e depuração USB habilitadas.

O Expo Go não executa este caso de localização em segundo plano. Use o build nativo de desenvolvimento.

## Verificação automatizada

```bash
npm install
npm test -- --runInBand
npx expo lint
npx tsc --noEmit
```

## Gerar e instalar no Android

```bash
npx expo prebuild --platform android --clean
cd android
./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

O Galaxy A51 usa a arquitetura `arm64-v8a`; limitar o build reduz o APK de desenvolvimento. Para outro aparelho, confirme a ABI com `adb shell getprop ro.product.cpu.abi`.

Com o cabo conectado, confirme antes que `adb devices -l` mostre o aparelho como `device`. Para desenvolvimento com Metro, volte à raiz e execute `npx expo start --dev-client`.

## Uso

1. Abra o aplicativo e toque em **Liberar permissões**. Autorize localização precisa, notificações e, nas Configurações do Android, selecione **Permitir o tempo todo**.
2. No Android, permita localização precisa durante o uso e depois **Permitir o tempo todo**.
3. Escolha um perfil e toque em **Iniciar coleta**.
4. Faça o percurso previsto; o perfil não muda durante a sessão.
5. Reabra o aplicativo, encerre a coleta e exporte o CSV.

As coordenadas permanecem no SQLite privado do aplicativo até a ação explícita de exportação. A exclusão exige confirmação.

O procedimento experimental completo está em [docs/pilot-protocol.md](docs/pilot-protocol.md), e o registro de verificações manuais em [docs/manual-verification.md](docs/manual-verification.md).

## Estrutura relevante

- `src/domain`: tipos, perfis, normalização e CSV;
- `src/storage`: banco SQLite e repositório transacional;
- `src/location`: permissões, ciclo da coleta e tarefa em segundo plano;
- `src/ui`: orquestração da tela;
- `src/app`: interface e inicialização global da tarefa.
