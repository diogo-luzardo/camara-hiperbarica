# Manual do administrador — Amazon Cognito

Para quem administra o sistema: criação do user pool, contas de funcionários, perfis, 2FA e desligamentos.
Guia para os funcionários: [../guia-acesso-funcionarios.md](../guia-acesso-funcionarios.md). Decisão técnica: [ADR 0003](../adr/0003-login-amazon-cognito.md).

## 1. Criar o user pool (uma vez por ambiente)

Pré-requisito: conta AWS criada e protegida conforme [conta-aws.md](conta-aws.md).

O template [infra/cognito-user-pool.yaml](../../infra/cognito-user-pool.yaml) cria o user pool (2FA obrigatório, senha de 12+ caracteres,
só o admin cria contas), os 4 grupos, o app client do backend e a tela de login.

> O template ainda não foi executado numa conta AWS. Na primeira criação, use o ambiente `dev` e siga a
> [validação ponta a ponta](#validação-ponta-a-ponta) antes de criar o de produção.

**Pelo console:** CloudFormation → *Create stack* → *Upload a template file* → selecione o arquivo e preencha:

| Parâmetro | dev | prod |
|---|---|---|
| `Ambiente` | `dev` | `prod` |
| `DominioPrefixo` | `clinica-ohb-dev` (precisa ser único na AWS) | `clinica-ohb` |
| `UrlAplicacao` | `http://localhost:3000` | `https://sistema.suaclinica.com.br` |

Região: **São Paulo (sa-east-1)**, conforme o ADR 0002.

**Pela linha de comando**, se tiver a AWS CLI:
```powershell
aws cloudformation deploy --region sa-east-1 --stack-name clinica-ohb-cognito-dev `
  --template-file infra/cognito-user-pool.yaml `
  --parameter-overrides Ambiente=dev DominioPrefixo=clinica-ohb-dev UrlAplicacao=http://localhost:3000
```

## 2. Configurar o backend

Os valores aparecem em *Outputs* da pilha. O segredo do app client fica em Cognito → User pool → App clients → *Client secret*.

| Variável | Onde pegar |
|---|---|
| `COGNITO_ISSUER_URL` | Output `CognitoIssuerUrl` |
| `COGNITO_CLIENT_ID` | Output `CognitoClientId` |
| `COGNITO_CLIENT_SECRET` | Console do Cognito (nunca no git, nunca em e-mail) |
| `COGNITO_DOMAIN_URL` | Output `CognitoDomainUrl` |
| `HTTP_PROXY_FORWARDING` | `true` só em produção, atrás do CloudFront |

- **Dev:** copie [backend/.env.example](../../backend/.env.example) para `backend/.env` (o git ignora esse arquivo) e rode:
  ```powershell
  cd backend; .\mvnw.cmd quarkus:dev      # API em :8080
  npm run dev:server                       # outro terminal; abra http://localhost:3000
  ```
- **Produção:** guarde as variáveis no **AWS Systems Manager Parameter Store** (tipo *SecureString*, plano padrão sem custo) e
  carregue-as no serviço do servidor. No CloudFront, o comportamento `/api/*` precisa de *cache policy* `CachingDisabled` e
  *origin request policy* `AllViewer`, para o cabeçalho `Host` chegar ao Quarkus.

## 3. Contas de funcionários

Cada pessoa tem **uma conta individual**. Nunca compartilhe contas: a auditoria registra quem acessou cada prontuário.

### Criar um acesso
Console: Cognito → User pool → *Users* → **Create user**
1. *Invitation message*: **Send an email invitation**.
2. *Email address*: e-mail da pessoa; marque **Mark email address as verified**.
3. *Temporary password*: **Generate a password**.
4. Depois de criado, abra o usuário → *Edit user attributes* e preencha `name` (nome completo) e, se houver,
   `custom:cargo`, `custom:registro_prof` (CRM/COREN) e `custom:departamento`.
5. Abra o usuário → *Group memberships* → **Add user to group** com **um** perfil:

| Grupo | Para quem | Pode |
|---|---|---|
| `administrador` | Direção, responsável pelo sistema | Tudo |
| `administrativo` | Recepção | Pacientes (cadastrar, editar), agenda completa, acervo (ver, digitalizar) |
| `operacional` | Enfermagem, operador da câmara | Ver pacientes, sessões completas, ver agenda, acervo (ver, digitalizar) |
| `financeiro` | Faturamento | Ver pacientes, sessões e agenda; financeiro completo |

A pessoa recebe um e-mail com a senha provisória, que vale 3 dias. No primeiro acesso ela cria a própria senha e cadastra o autenticador.
Se a senha provisória vencer: usuário → *Reset password*.

Sem grupo, a pessoa entra mas não vê nenhum dado; a tela avisa para procurar o administrador.

Linha de comando (equivalente):
```powershell
$POOL="sa-east-1_XXXXXXXXX"
aws cognito-idp admin-create-user --user-pool-id $POOL --username fulana@clinica.com.br `
  --user-attributes Name=email,Value=fulana@clinica.com.br Name=email_verified,Value=true Name=name,Value="Fulana de Tal" `
  --desired-delivery-mediums EMAIL
aws cognito-idp admin-add-user-to-group --user-pool-id $POOL --username fulana@clinica.com.br --group-name operacional
```

### Trocar o perfil
Remova o grupo antigo e adicione o novo. A troca vale **em até 15 minutos**, ou imediatamente se a pessoa sair e entrar de novo.

### Esqueceu a senha
A própria pessoa resolve em **"Esqueceu sua senha?"** na tela de login: recebe um código por e-mail. O 2FA continua sendo pedido.

### Perdeu ou trocou o celular (2FA)
1. Confirme a identidade da pessoa **pessoalmente ou por telefone**. Nunca só por e-mail ou mensagem.
2. Console: usuário → *Multi-factor authentication* → desative o *Authenticator app*.
   CLI: `aws cognito-idp admin-set-user-mfa-preference --user-pool-id $POOL --username EMAIL --software-token-mfa-settings Enabled=false,PreferredMfa=false`
3. No próximo login, o Cognito pede para cadastrar um novo autenticador.
4. **Validar esse procedimento no pool de dev** antes de precisar dele em produção. Se o Cognito não pedir o novo cadastro,
   a alternativa é excluir e recriar a conta, que mantém o mesmo e-mail e o mesmo histórico de auditoria.

### Desligamento ou afastamento
1. Usuário → **Disable user** (não exclua: o histórico de auditoria fica ligado à conta).
2. Usuário → **Sign out globally**, que revoga as renovações de sessão.
3. O acesso termina em **até 15 minutos** (validade dos tokens).

## 4. Auditoria

- **Acessos à API:** tabela `access_audit_log` no banco (quem, quando, método, caminho com o id do registro, resultado, IP).
  Exemplo: quem abriu um prontuário:
  ```sql
  SELECT occurred_at, user_name, http_method, status_code, ip_address
  FROM access_audit_log WHERE path LIKE '/api/patients/<id-do-paciente>%' ORDER BY occurred_at DESC;
  ```
- **Logins, falhas de senha e de 2FA:** no próprio Cognito, nos eventos de autenticação do usuário.

## Validação ponta a ponta

Roteiro para o primeiro uso com o Cognito real. Os testes automatizados não cobrem o Cognito.

1. Crie um usuário de teste no grupo `operacional` e abra `http://localhost:3000` com `npm run dev:server`.
2. "Entrar com a conta da clínica" leva à tela do Cognito **em português**.
3. Com a senha provisória, o Cognito pede uma nova senha (mínimo de 12 caracteres) e mostra o **QR Code do autenticador**.
4. Depois do código de 6 dígitos, volta ao sistema logado como operacional. O menu não mostra troca de perfil.
5. No DevTools: o cookie `q_session*` é `HttpOnly`; `localStorage` não tem pacientes nem token.
6. Ações de recepção, como cadastrar paciente, são recusadas com aviso de permissão.
7. "Encerrar sessão" volta à tela de login. Entrar de novo pede **senha e código**.
8. Apague o cookie `q_session*` e clique em qualquer coisa: a tela volta ao login ("sessão expirou").
9. Deixe 30 min sem uso: a sessão é encerrada com aviso.
10. A tabela `access_audit_log` tem os acessos do usuário de teste.
11. Teste o procedimento de **celular perdido** com esse usuário.
