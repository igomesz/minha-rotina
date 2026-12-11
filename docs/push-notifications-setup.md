# Configurar notificações push

Este recurso usa Web Push (VAPID), uma Edge Function do Supabase e `pg_cron` para enviar os lembretes mesmo quando o app está fechado. O push não fica ativo até concluir os passos abaixo. O SQL é aditivo: cria apenas as tabelas novas de notificações e não altera as tabelas, funções, políticas ou dados existentes.

## 1. Gerar as chaves

No terminal, execute:

```powershell
npx --yes web-push generate-vapid-keys
```

Guarde os valores `Public Key` e `Private Key`. A chave pública pode ser usada no app. **Nunca** coloque a chave privada no front-end, no GitHub ou em um arquivo `.env` enviado ao repositório.

Gere também um segredo exclusivo para a chamada do agendador:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 2. Configurar as chaves

### Vercel — chave pública

1. Abra o projeto no painel da Vercel.
2. Vá a **Settings → Environment Variables**.
3. Adicione `VITE_VAPID_PUBLIC_KEY` com o valor `Public Key`.
4. Marque **Production** (e **Preview**, se quiser testar em previews) e salve.
5. Faça um novo deploy para que o front-end carregue a variável. A chave pública também pode ser colocada no `.env` local, que não deve ser enviado ao Git.

O `.env.example` já contém um campo de exemplo. Substitua-o apenas no seu ambiente local; não cole uma chave privada nesse arquivo.

### Supabase — chaves privadas e segredo do cron

No terminal, entre na sua conta e vincule o projeto:

```powershell
npx supabase init
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
```

Execute `npx supabase init` somente se ainda não existir `supabase/config.toml`, `supabase/config.json` ou `supabase/config.jsonc` no projeto. Não use `--force`.

Na página do projeto Supabase, encontre o `Project Ref` em **Settings → General**. Depois configure os secrets da Edge Function:

```powershell
npx supabase secrets set "VAPID_PUBLIC_KEY=SUA_CHAVE_PUBLICA" "VAPID_PRIVATE_KEY=SUA_CHAVE_PRIVADA" "VAPID_SUBJECT=mailto:SEU_EMAIL" "CRON_SECRET=SEU_SEGREDO_ALEATORIO"
```

Substitua cada valor pelo seu próprio dado. `VAPID_SUBJECT` deve ser um endereço de e-mail seu ou uma URL `https://` de contato. O Supabase já fornece à função as variáveis próprias do projeto; não adicione a chave `service_role` manualmente.

## 3. Adicionar as tabelas no Supabase

1. No painel Supabase, abra **SQL Editor → New query**.
2. Abra [`supabase/push-notifications.sql`](../supabase/push-notifications.sql), copie todo o conteúdo e execute-o no SQL Editor.
3. Confirme que a execução terminou sem erros.

Não execute esse script em um banco local ou de produção sem antes conferir se o projeto selecionado é o correto. Ele foi preparado para poder ser executado novamente.

## 4. Ativar as extensões

No painel Supabase, abra **Database → Extensions** e habilite:

- `pg_cron`
- `pg_net`
- `supabase_vault` (Vault)

O Vault armazena o endereço do projeto e o segredo do cron de forma protegida para o agendador.

## 5. Publicar a função e agendar a execução

### Publicar a Edge Function

Com o diretório do projeto aberto no terminal:

```powershell
npx supabase functions deploy push-notifications --no-verify-jwt
```

O endpoint valida o JWT do usuário para o botão de teste e exige `CRON_SECRET` no cabeçalho para o agendador. Por isso, o deploy precisa usar `--no-verify-jwt`; sem as validações internas, as chamadas de envio agendado e de teste são rejeitadas.

### Guardar os dados de cron no Vault

1. No painel Supabase, abra **Database → Vault**.
2. Adicione um segredo chamado `minha_rotina_supabase_url` com o valor `https://SEU_PROJECT_REF.supabase.co`.
3. Adicione um segredo chamado `push_cron_secret` com o mesmo valor configurado em `CRON_SECRET`.

Não publique nem compartilhe esses valores.

### Criar o agendamento a cada minuto

No SQL Editor do Supabase, execute este trecho depois de ativar as extensões, publicar a função e criar os dois segredos no Vault:

```sql
select cron.unschedule(jobid)
from cron.job
where jobname = 'minha-rotina-push-a-cada-minuto';

select cron.schedule(
  'minha-rotina-push-a-cada-minuto',
  '* * * * *',
  $job$
    select net.http_post(
      url := (
        select decrypted_secret || '/functions/v1/push-notifications'
        from vault.decrypted_secrets
        where name = 'minha_rotina_supabase_url'
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'push_cron_secret'
        )
      ),
      body := '{"action":"dispatch"}'::jsonb
    );
  $job$
);
```

Esse trecho remove primeiro um agendamento anterior com o mesmo nome para evitar duplicatas. A função usa uma janela de tolerância e uma chave de deduplicação para evitar perder ou repetir lembretes quando uma execução atrasa.

Depois, abra **Integrations → Cron** no painel e confira o histórico do job `minha-rotina-push-a-cada-minuto`. Execuções com erro também ficam registradas em `cron.job_run_details`.

## 6. Testar no Chrome e no iPhone

### Chrome no computador

1. Acesse o app em `http://localhost:5173` ou no domínio de produção. Em localhost, o navegador permite Web Push.
2. Entre na sua conta e abra a aba **Hoje**.
3. Clique em **Ativar notificações** e permita as notificações quando o navegador perguntar.
4. Clique em **Enviar teste**. A notificação deve aparecer mesmo que a aba fique em segundo plano.
5. Para testar lembretes agendados, configure uma tarefa com horário futuro e aguarde o horário de antecedência selecionado. Confira o histórico em **Integrations → Cron**.

### iPhone

1. Confirme que o iPhone usa iOS 16.4 ou posterior.
2. No Safari, abra o endereço HTTPS de produção do app.
3. Toque em **Compartilhar → Adicionar à Tela de Início** e confirme.
4. Abra o app pelo ícone novo na tela inicial — não pela aba do Safari —, entre na conta e vá para **Hoje**.
5. Toque em **Ativar notificações** e permita o pedido do iOS.
6. Toque em **Enviar teste**. Para testar com o app fechado, feche-o e envie um lembrete de teste agendado; o botão de teste envia enquanto a tela do app está aberta.

Se a permissão tiver sido negada, abra **Ajustes → Notificações**, selecione o app e permita notificações. Se a opção não aparecer, remova o app da tela inicial, adicione-o novamente pelo Safari e abra o ícone instalado.
