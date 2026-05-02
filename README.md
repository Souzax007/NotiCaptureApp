# NotiCapture

Aplicativo Android que monitora a barra de notificações do sistema e registra tudo que chega — de qualquer app instalado — para consulta posterior dentro do próprio app.

---

## Para usuários comuns

### Requisitos
- Dispositivo Android (versão 6.0 ou superior)
- Permissão de **Acesso a Notificações** concedida ao NotiCapture

### Instalação do APK

1. Acesse o link do build mais recente no seu celular Android:
   ```
   https://expo.dev/accounts/souzax007/projects/NotiCaptureApp/builds/010b170f-e510-4076-ac95-67be208e72ef
   ```
2. Toque em **Download** para baixar o APK.
3. Abra o arquivo baixado. Se solicitado, permita a instalação de fontes desconhecidas nas configurações do Android.
4. Após instalar, abra o **NotiCapture**.
5. Na tela inicial, toque em **Ativar Acesso a Notificações** e habilite o app na lista que aparecer.
6. Volte ao NotiCapture — o status deve exibir **Ativo**.

### Como usar

- As notificações de qualquer app começam a ser capturadas automaticamente após a permissão ser concedida.
- A tela atualiza sozinha a cada 3 segundos. Também é possível tocar em **Atualizar** manualmente.
- Use o campo de **busca** para filtrar por app, título ou conteúdo.
- Use os **chips de filtro** abaixo da busca para ver só as notificações de um app específico.
- **Limpar tudo** apaga todas as notificações e logs salvos.
- **Limpar logs** apaga apenas os registros internos de debug, sem remover as notificações.
- Ative o **Modo debug** para ver o histórico de eventos do listener em segundo plano e diagnósticos em tempo real.
- Ative **Exibir payload bruto** (dentro do modo debug) para ver todos os campos enviados pelo Android em cada notificação.

---

## Para desenvolvedores

### Tecnologias utilizadas

| Tecnologia | Versão | Papel |
|---|---|---|
| Expo SDK | 55 | Plataforma base |
| React Native | 0.83 | UI mobile |
| React | 19 | Camada de componentes |
| Expo Router | 55 | Navegação baseada em arquivos |
| react-native-notification-listener | 5 | Captura de notificações Android |
| @react-native-async-storage/async-storage | 2 | Persistência local |
| TypeScript | 5.9 | Tipagem estática |
| EAS Build | — | Build na nuvem (Expo) |

### Pré-requisitos

| Ferramenta | Versão mínima | Instalação |
|---|---|---|
| Node.js | 18 | https://nodejs.org |
| npm | 9 | Incluído com o Node.js |
| Git | qualquer | https://git-scm.com |
| Expo CLI | — | `npm install -g expo-cli` |
| EAS CLI | — | `npm install -g eas-cli` |
| Conta Expo | — | https://expo.dev/signup |

> Android Studio só é necessário para builds locais. O EAS Build realiza o build na nuvem sem precisar do Android Studio instalado.

### Instalação do ambiente

```bash
# 1. Clone o repositório
git clone <url-do-repositorio>
cd NotiCaptureApp

# 2. Instale as dependências
#    (o .npmrc já está configurado com legacy-peer-deps, não é necessário flag extra)
npm install

# 3. Autentique no Expo (necessário para builds e EAS)
eas login
```

### Variáveis de ambiente

O projeto não exige variáveis de ambiente próprias. O único dado sensível é o **projectId do EAS**, que fica em `app.json` e é público por padrão.

Se você for hospedar um fork, atualize o `projectId` em `app.json`:
```json
"extra": {
  "eas": {
    "projectId": "<seu-project-id>"
  }
}
```

### Rodar em desenvolvimento

```bash
# Inicia o servidor Metro
npm start
```

> Para o listener de notificações funcionar, o app precisa ter sido instalado como APK no dispositivo. Ele **não funciona no Expo Go**, pois depende de módulo nativo.
>
> Para testar com módulos nativos, gere um APK de desenvolvimento:
> ```bash
> npx eas build -p android --profile development --non-interactive
> ```
> Instale o APK gerado no dispositivo e então conecte via `npm start`.

### Regenerar pasta android (se necessário)

A pasta `android/` não está no repositório (é ignorada pelo `.gitignore`) porque o EAS reconstrói ela na nuvem. Se precisar dela localmente:

```bash
npx expo prebuild --platform android --clean
```

### Gerar APK de teste

```bash
npx eas build -p android --profile apk --non-interactive
```

### Gerar build de produção (AAB para Google Play)

```bash
npx eas build -p android --profile production --non-interactive
```

---

## Estrutura de arquivos

```
NotiCaptureApp/
│
├── index.js                        # Entrypoint do app — registra a Headless Task
│                                   # do listener antes de qualquer outro módulo
│
├── app.json                        # Configuração Expo: nome, ícones, permissões,
│                                   # plugins e ID do projeto EAS
│
├── eas.json                        # Perfis de build do EAS (apk, production, preview)
│
├── package.json                    # Dependências e scripts npm
│
├── tsconfig.json                   # Configuração do TypeScript
│
├── eslint.config.js                # Regras de lint (eslint-config-expo)
│
├── expo-env.d.ts                   # Tipos gerados pelo Expo para rotas tipadas
│
├── .npmrc                          # Configuração npm (legacy-peer-deps habilitado)
│
├── app/
│   ├── _layout.tsx                 # Layout raiz: configura tema, fontes e
│   │                               # estrutura de navegação com Expo Router
│   └── (tabs)/
│       └── index.tsx               # Tela principal — lista de notificações,
│                                   # busca, filtros, opções e painel de debug
│
├── lib/
│   └── notifications-store.ts     # Lógica de persistência: salva e lê
│                                   # notificações e eventos do listener via
│                                   # AsyncStorage; normaliza o payload Android
│
├── hooks/
│   ├── use-color-scheme.ts         # Hook de detecção do tema do sistema (Android/iOS)
│   └── use-color-scheme.web.ts     # Variante para Web
│
└── assets/
    └── images/                     # Ícones e imagens do app (ícone, splash, favicon,
                                    # ícones adaptáveis Android)
```

### Fluxo de captura de notificações

```
Android emite notificação
        ↓
RNAndroidNotificationListener (serviço nativo)
        ↓
Headless JS Task (index.js) — roda em background mesmo com app fechado
        ↓
saveNotificationFromHeadlessPayload() — lib/notifications-store.ts
        ↓
AsyncStorage (persistência local)
        ↓
app/(tabs)/index.tsx — lê e exibe na tela (polling a cada 3s)
```

### Permissões necessárias pelo app

| Permissão Android | Motivo |
|---|---|
| `BIND_NOTIFICATION_LISTENER_SERVICE` | Ouvir a barra de notificações |
| `RECEIVE_BOOT_COMPLETED` | Reativar o listener após reinicialização |
| `WAKE_LOCK` | Manter o processo acordado ao receber notificação |
| `FOREGROUND_SERVICE` | Garantir execução em background |
