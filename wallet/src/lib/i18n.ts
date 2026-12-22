export type Lang = 'en' | 'es';

export interface StageCopy {
  title: string;
  /** One line for the stage list. */
  short: string;
  /** What is happening, for someone who has never heard of ML-DSA. */
  body: string;
  /** Why it matters. */
  why: string;
}

interface Copy {
  network: string;
  ledger: string;
  heal: { restoring: string; step: string; restored: string; failed: string; steps: Record<string, string> };
  kicker: string;
  headline: string;
  rosetteCaption: string;
  rosetteFingerprint: string;
  account: string;
  notDeployed: string;
  copy: string;
  copied: string;
  send: string;
  receive: string;
  receivePanel: { title: string; body: string };
  rotate: string;
  rotatePanel: { title: string; body: string; password: string; go: string; running: string; wrong: string; verified: string };
  rotateStages: { payload: string; settled: string };
  agentStages: { addPayload: string; addSettled: string; revokePayload: string; revokeSettled: string };
  agents: {
    tab: string;
    title: string;
    lead: string;
    none: string;
    create: string;
    label: string;
    labelHint: string;
    asset: string;
    recipients: string;
    recipientsHint: string;
    recipientPlaceholder: string;
    addRecipient: string;
    removeRecipient: string;
    recipientBad: string;
    recipientDup: string;
    recipientMax: string;
    recipientCount: (n: number) => string;
    anyWarning: string;
    maxPerPayment: string;
    budget: string;
    window: string;
    windows: { hour: string; day: string; week: string };
    windowsEvery: { hour: string; day: string; week: string };
    expiry: string;
    expiries: { day: string; week: string; month: string };
    review: string;
    reviewTitle: string;
    summary: (p: { label: string; max: string; budget: string; asset: string; window: string; to: string; until: string }) => string;
    cannot: string;
    approve: string;
    sign: string;
    back: string;
    issuedTitle: string;
    issuedLead: string;
    agentKey: string;
    download: string;
    config: string;
    done: string;
    available: string;
    expiresIn: string;
    expired: string;
    revoke: string;
    revoked: string;
    anyone: string;
    onlyTo: string;
    invalid: string;
  };
  tips: {
    copy: string;
    send: string;
    sendLocked: string;
    activate: string;
    receive: string;
    agents: string;
    rotate: string;
    getXlm: string;
    watch: string;
    tour: string;
    next: string;
    runAll: string;
    attacker: string;
    stage: string;
    addRecipient: string;
    approve: string;
    revoke: string;
  };
  tour: {
    open: string;
    next: string;
    back: string;
    skip: string;
    finish: string;
    count: (i: number, n: number) => string;
    steps: Record<
      'create' | 'langs' | 'specimen' | 'journey' | 'balance' | 'primary' | 'receive' | 'agents' | 'rotate' | 'fund' | 'watch' | 'rosette' | 'help',
      { title: string; body: string }
    >;
  };
  journey: {
    label: string;
    steps: { key: string; fund: string; activate: string; move: string };
    now: string;
    ready: string;
    running: { fund: string; activate: string; send: string; rotate: string; agent: string };
  };
  lattice: { pk: string; sig: string };
  plug: { agent: string; wallet: string; idle: string; connecting: string; authorizing: string; authorized: string; revoked: string };
  getXlm: string;
  activate: string;
  activating: string;
  funding: string;
  watch: string;
  create: {
    title: string;
    lead: string;
    password: string;
    repeat: string;
    mismatch: string;
    tooShort: string;
    go: string;
    restore: string;
    seedLabel: string;
    restoreGo: string;
    backupTitle: string;
    backupLead: string;
    backupDone: string;
    continue: string;
    accountLabel: string;
    backupAddress: string;
    rotatedTitle: string;
    rotatedLead: string;
  };
  unlock: { title: string; password: string; go: string; wrong: string; forget: string; forgetConfirm: string };
  sendForm: { asset: string; to: string; amount: string; go: string; attacker: string; attackerHint: string };
  process: {
    title: string;
    lead: string;
    stepMode: string;
    next: string;
    runAll: string;
    done: string;
    rejected: string;
    rejectedBody: string;
    rejectedWhy: string;
    sample: string;
    again: string;
  };
  stages: [StageCopy, StageCopy, StageCopy, StageCopy, StageCopy, StageCopy];
  meters: {
    size: string;
    vsClassic: string;
    context: string;
    next: string;
    instructions: string;
    ofLimit: string;
    fee: string;
    signedIn: string;
    expires: string;
    nonce: string;
    networkId: string;
    calls: string;
    payload: string;
    txHash: string;
    explorer: string;
  };
  bars: { classicKey: string; pqKey: string; classicSig: string; pqSig: string };
  errors: { generic: string; relay: string; balance: string; trustline: string };
}

const en: Copy = {
  network: 'testnet',
  ledger: 'ledger',
  heal: {
    restoring: 'Testnet was reset: redeploying Qustody\'s contracts at their usual addresses.',
    step: 'Now:',
    restored: 'Testnet contracts restored automatically. You can use the wallet.',
    failed: 'Testnet contracts could not be restored yet. Try again in a minute.',
    steps: {
      'fund-deployer': 'funding the deployer account',
      'xlm-contract': 'creating the XLM contract',
      'upload-account': 'uploading the account code',
      'upload-factory': 'uploading the factory code',
      'deploy-factory': 'deploying the factory',
      'fund-seller': 'funding the paid API account',
      'usdc-contract': 'creating the USDC contract',
    },
  },
  kicker: 'Post-quantum custody · Stellar',
  headline: 'Funds only a lattice key can move.',
  rosetteCaption: "Drawn from this account's 1,952-byte ML-DSA-65 public key. No two accounts share a rosette.",
  rosetteFingerprint: 'key fingerprint',
  account: 'Custody account',
  notDeployed: 'Address reserved for your key. Activate it to start moving funds.',
  copy: 'Copy address',
  copied: 'Copied',
  send: 'Send',
  receive: 'Receive',
  receivePanel: {
    title: 'Your address',
    body: 'Send XLM or USDC here from any Stellar wallet. A contract address needs no trustline, so USDC arrives without setting anything up.',
  },
  rotate: 'Rotate key',
  rotatePanel: {
    title: 'Replace the key',
    body: 'Your browser generates a new ML-DSA key and the current one signs the change. The address stays the same; from then on only the new key can move funds. Enter your password to re-encrypt the new key.',
    password: 'Password',
    go: 'Generate a new key and rotate',
    running: 'Rotating…',
    wrong: 'Wrong password.',
    verified: 'The account now holds the new key (read back from the chain).',
  },
  rotateStages: {
    payload: 'This time the call to approve is rotate_key on your own account, carrying the new public key. The same nonce and expiry rules apply, so this signature can change the key once and nothing else.',
    settled: 'Settled. The account checked the old key one last time and stored the new one. Signatures from the old key are now refused, exactly like an attacker\'s.',
  },  agentStages: {
    addPayload: "This time the call to approve is add_session on your own account: the agent's public key and the limits you reviewed. Your main key signs it; the agent's key never could.",
    addSettled: "Settled. The agent's key now exists with exactly these limits. The account itself checks every payment it signs against them.",
    revokePayload: 'The call to approve is revoke_session on your own account. Your main key signs it.',
    revokeSettled: "Settled. The agent's key is gone; anything it signs from now on is refused.",
  },
  agents: {
    tab: 'Agents',
    title: 'Keys for AI agents',
    lead: 'Give an agent its own post-quantum key with limits the account enforces itself: one asset, a cap per payment, a budget per period, optional recipients and an expiry. Your main key stays with you; the agent can never change its limits, your key or the account code.',
    none: 'No agent keys yet.',
    create: 'New agent key',
    label: 'Name',
    labelHint: 'Only for you, e.g. "research agent"',
    asset: 'Asset it may spend',
    recipients: 'Allowed recipients',
    recipientsHint: 'Add them one at a time. With none listed, the agent may pay anyone.',
    recipientPlaceholder: 'G… or C… address',
    addRecipient: 'Add',
    removeRecipient: 'Remove',
    recipientBad: 'That is not a Stellar G… or C… address.',
    recipientDup: 'That address is already on the list.',
    recipientMax: 'The account accepts at most 16 recipients.',
    recipientCount: (n) => `${n} of 16`,
    anyWarning: 'Any recipient: the agent could pay anyone, within its limits.',
    maxPerPayment: 'Most per payment',
    budget: 'Budget per period',
    window: 'Period',
    windows: { hour: '1 hour', day: '1 day', week: '1 week' },
    windowsEvery: { hour: 'hour', day: 'day', week: 'week' },
    expiry: 'Key expires after',
    expiries: { day: '1 day', week: '7 days', month: '30 days' },
    review: 'Review limits',
    reviewTitle: 'Approve these limits',
    summary: ({ label, max, budget, asset, window, to, until }) =>
      `"${label}" can spend at most ${max} ${asset} per payment and ${budget} ${asset} every ${window}, ${to}, until ${until}.`,
    cannot: 'It can never change these limits, create other keys, rotate your key or upgrade the account.',
    approve: 'I approve these limits',
    sign: 'Sign with my main key',
    back: 'Back',
    issuedTitle: 'Give this key to your agent',
    issuedLead: 'This is the only time it is shown. Save it where the agent runs (for example ~/.config/qustody/agent-session.seed, mode 0600). Anyone with it can spend within these limits, and nothing more.',
    agentKey: 'Agent key (32-byte seed)',
    download: 'Download key file',
    config: 'MCP server configuration',
    done: 'Done',
    available: 'available now',
    expiresIn: 'expires in',
    expired: 'expired',
    revoke: 'Revoke',
    revoked: 'Revoked or expired',
    anyone: 'to any recipient',
    onlyTo: 'only to',
    invalid: 'Check the amounts: positive, and the cap no larger than the budget. Recipients must be Stellar addresses.',
  },

  tips: {
    copy: 'Copies the full C… address of this account to the clipboard.',
    send: 'Opens the transfer form. You sign with your ML-DSA key and watch every stage on chain.',
    sendLocked: 'Activate the account first: until then it cannot sign transfers.',
    activate: 'Deploys your smart account through the factory. Its address was fixed by your key before it existed.',
    receive: 'Shows the address to share. Anyone can pay XLM or USDC into it.',
    agents: 'Give an AI agent its own key with limits the account enforces: per payment, per period, recipients, expiry.',
    rotate: 'Replaces the ML-DSA key on the same account. The old key stops working the moment it settles.',
    getXlm: 'Asks the testnet friendbot for 10,000 free test XLM. Test money only.',
    watch: 'Opens the step-by-step view of how a signature is built and checked, with real numbers.',
    tour: 'A short guided tour of the wallet.',
    next: 'Lets the flow continue to the next stage and pauses again.',
    runAll: 'Lets the rest of the stages run without pausing.',
    attacker: 'Signs with a different key, like someone who does not have yours. The account refuses it.',
    stage: 'Go back to this stage to read it again.',
    addRecipient: 'Adds this address to the list. The agent may pay only the addresses listed.',
    approve: 'You have to approve the limits before your main key can sign them.',
    revoke: "Signs revoke_session with your main key. The agent's key stops working immediately.",
  },
  tour: {
    open: 'Tour',
    next: 'Next',
    back: 'Back',
    skip: 'Skip',
    finish: 'Finish',
    count: (i, n) => `${i} of ${n}`,
    steps: {
      create: { title: 'Your key is born here', body: 'Pick a password and the browser generates an ML-DSA-65 key. It never leaves this device.' },
      langs: { title: 'English or Spanish', body: 'Switch language at any time; nothing else changes.' },
      specimen: { title: 'A rosette per key', body: 'Every key engraves its own guilloche figure, like a banknote. This one is a sample until you have yours.' },
      journey: { title: 'Where you are', body: 'Your account goes from key to first payment. The bar marks what is done, what comes next and what is running right now.' },
      balance: { title: 'Balances and address', body: 'XLM and USDC held by the smart account. Its address starts with C because it is a contract, not a classic G account.' },
      primary: { title: 'Activate, then send', body: 'Activate deploys the account; after that this button sends XLM or USDC, signed with ML-DSA.' },
      receive: { title: 'Receive', body: 'The address to share. Payments in need no signature from you.' },
      agents: { title: 'Keys for AI agents', body: 'Give an agent a key with limits the account itself enforces. You approve them, your main key signs them, and you can revoke it.' },
      rotate: { title: 'Rotate the key', body: 'Swap the ML-DSA key and keep the same address and funds.' },
      fund: { title: 'Test money', body: 'Testnet XLM from the friendbot, to pay fees and try transfers.' },
      watch: { title: 'See it sign', body: 'Every operation opens a step-by-step view: payload, ML-DSA signature, on-chain check and settlement.' },
      rosette: { title: 'Your rosette', body: 'Drawn from your public key. It sweeps while you sign and ripples when the chain answers.' },
      help: { title: 'Hover for help', body: 'Rest the pointer on any button, or focus it with the keyboard, to see what it does. This tour is always here.' },
    },
  },
  journey: {
    label: 'Account progress',
    steps: { key: 'Key', fund: 'Fund', activate: 'Activate', move: 'First move' },
    now: 'Next',
    ready: 'Account ready',
    running: { fund: 'Funding from friendbot', activate: 'Deploying the account', send: 'Transfer', rotate: 'Key rotation', agent: 'Agent key' },
  },
  lattice: {
    pk: 'Grid of the 1,952 bytes of the ML-DSA-65 public key',
    sig: 'Grid of the bytes of the ML-DSA-65 signature',
  },
  plug: {
    agent: 'Agent',
    wallet: 'Your account',
    idle: 'Not connected',
    connecting: 'Proposing limits',
    authorizing: 'Your key signs the limits',
    authorized: 'Connected within limits',
    revoked: 'Disconnected',
  },
  getXlm: 'Get 10,000 test XLM',
  activate: 'Activate account',
  activating: 'Activating…',
  funding: 'Funding…',
  watch: 'See how it signs',
  create: {
    title: 'Create a post-quantum wallet',
    lead: 'Your browser generates an ML-DSA key. It never leaves this device; the password encrypts it here.',
    password: 'Password',
    repeat: 'Repeat password',
    mismatch: 'Passwords do not match.',
    tooShort: 'Use at least 10 characters.',
    go: 'Generate key',
    restore: 'I have a recovery seed',
    seedLabel: 'Recovery seed (64 hex characters)',
    restoreGo: 'Restore wallet',
    backupTitle: 'Write down your recovery seed',
    backupLead: 'These 32 bytes are the only key to your account. Anyone with them can move your funds; without them, nobody can recover it. On testnet this is practice.',
    backupDone: 'I have saved it',
    continue: 'Continue',
    accountLabel: 'Account address (only if you rotated the key)',
    backupAddress: 'Account address',
    rotatedTitle: 'Write down your new recovery seed',
    rotatedLead: 'Your account now answers to this new key. Keep the seed and the address together: after a rotation the address no longer follows from the key.',
  },
  unlock: {
    title: 'Unlock your wallet',
    password: 'Password',
    go: 'Unlock',
    wrong: 'Wrong password.',
    forget: 'Remove wallet from this device',
    forgetConfirm: 'This deletes the encrypted key from this browser. Without the recovery seed the account is lost. Continue?',
  },
  sendForm: {
    asset: 'Asset',
    to: 'Destination (G… or C…)',
    amount: 'Amount',
    go: 'Sign and send',
    attacker: 'Try it as an attacker',
    attackerHint: 'Signs with a different ML-DSA key, as someone without yours would. The network refuses it and no fee is spent.',
  },
  process: {
    title: 'What just happened, step by step',
    lead: 'Every number below comes from the transaction you are making, on Stellar testnet.',
    stepMode: 'Step by step',
    next: 'Next step',
    runAll: 'Run to the end',
    done: 'Settled on Stellar',
    rejected: 'Rejected by the account',
    rejectedBody: "The signature is valid ML-DSA, but not from this account's key. __check_auth refused it, so the transfer never reached the ledger.",
    again: 'Close',
    rejectedWhy: 'No fee was spent: the network refused the authorization while simulating it, before any transaction was sent.',
    sample: 'Every key draws its own rosette. Yours appears once it is generated.',
  },
  stages: [
    {
      title: 'A key born in your browser',
      short: 'Key',
      body: 'A random 32-byte seed expands into an ML-DSA-65 key pair (FIPS 204). The public half is 1,952 bytes, 61 times the 32 bytes of the Ed25519 key behind every G… address.',
      why: "ML-DSA rests on lattice problems that, as far as anyone knows, quantum computers cannot solve. Ed25519 does not: Shor's algorithm would recover its private key from the public one.",
    },
    {
      title: 'An account that answers only to that key',
      short: 'Account',
      body: 'The factory contract deploys a Soroban smart account holding your public key. Its address is derived from the key itself, so it was known before the account existed.',
      why: 'No admin, no recovery address, no Ed25519 signer. Even changing the key or the code needs a signature from the current ML-DSA key.',
    },
    {
      title: 'Exactly what you authorize',
      short: 'Payload',
      body: 'The network says which calls need your approval: here, the token contract (XLM or USDC) moving funds out of your account. That call, the network id, a single-use nonce and an expiry ledger are hashed into 32 bytes.',
      why: 'The signature covers this hash and nothing else, so it cannot be replayed on another network, reused after it expires, or bent to a different amount or destination.',
    },
    {
      title: 'Signed with ML-DSA',
      short: 'Signature',
      body: 'Your browser signs the 32 bytes, followed by this account\'s address, with the ML-DSA key under the context "qustody/auth/v2". The result is 3,309 bytes, against 64 for a classic signature.',
      why: 'The address ties the signature to this account even if the same key controlled another one, and the context means a signature this key makes for anything else cannot be passed off as a Qustody authorization.',
    },
    {
      title: 'Verified on-chain',
      short: 'Verification',
      body: "The account contract's __check_auth runs the ML-DSA verification that Protocol 30 (CAP-87) added to Soroban as a native host function. Wrong key, wrong payload or wrong context: the transfer stops here.",
      why: 'The check runs on every validator, inside the transaction, at a cost of a few million instructions out of a 400 million budget.',
    },
    {
      title: 'Settled',
      short: 'Settled',
      body: 'A relayer (OpenZeppelin Channels) submitted the transaction and paid the network fee. It never held any power over your funds: it carried a signature it could not have made.',
      why: 'The transaction is public. Open it in the explorer and check every value above.',
    },
  ],
  meters: {
    size: 'Size',
    vsClassic: 'vs classic',
    context: 'Context',
    next: 'Next',
    instructions: 'Instructions',
    ofLimit: 'of the per-transaction limit',
    fee: 'Fee charged',
    signedIn: 'Signed in',
    expires: 'Valid until ledger',
    nonce: 'Nonce',
    networkId: 'Network id',
    calls: 'Call to authorize',
    payload: 'Payload (SHA-256)',
    txHash: 'Transaction',
    explorer: 'Open in explorer',
  },
  bars: {
    classicKey: 'Ed25519 public key',
    pqKey: 'ML-DSA-65 public key',
    classicSig: 'Ed25519 signature',
    pqSig: 'ML-DSA-65 signature',
  },
  errors: {
    generic: 'Something went wrong:',
    relay: 'The relayer did not accept the transaction. Try again in a minute.',
    balance: 'Not enough balance for that amount.',
    trustline: 'That G… account has no trustline for this asset, so it cannot receive it. Contract (C…) addresses need none.',
  },
};

const es: Copy = {
  network: 'testnet',
  ledger: 'ledger',
  heal: {
    restoring: 'Testnet se ha reiniciado: volviendo a desplegar los contratos de Qustody en sus direcciones de siempre.',
    step: 'Ahora:',
    restored: 'Contratos de testnet restaurados automáticamente. Ya puedes usar la wallet.',
    failed: 'Todavía no se han podido restaurar los contratos de testnet. Vuelve a intentarlo en un minuto.',
    steps: {
      'fund-deployer': 'dando fondos a la cuenta de despliegue',
      'xlm-contract': 'creando el contrato de XLM',
      'upload-account': 'subiendo el código de la cuenta',
      'upload-factory': 'subiendo el código de la factoría',
      'deploy-factory': 'desplegando la factoría',
      'fund-seller': 'dando fondos a la cuenta de la API de pago',
      'usdc-contract': 'creando el contrato de USDC',
    },
  },
  kicker: 'Custodia poscuántica · Stellar',
  headline: 'Fondos que solo mueve una clave de retículos.',
  rosetteCaption: 'Dibujada a partir de la clave pública ML-DSA-65 de esta cuenta, de 1952 bytes. No hay dos cuentas con la misma roseta.',
  rosetteFingerprint: 'huella de la clave',
  account: 'Cuenta de custodia',
  notDeployed: 'Dirección reservada para tu clave. Actívala para empezar a mover fondos.',
  copy: 'Copiar dirección',
  copied: 'Copiada',
  send: 'Enviar',
  receive: 'Recibir',
  receivePanel: {
    title: 'Tu dirección',
    body: 'Envía aquí XLM o USDC desde cualquier wallet de Stellar. Una dirección de contrato no necesita trustline, así que el USDC llega sin configurar nada.',
  },
  rotate: 'Rotar clave',
  rotatePanel: {
    title: 'Cambiar la clave',
    body: 'Tu navegador genera una clave ML-DSA nueva y la actual firma el cambio. La dirección no cambia; desde entonces solo la clave nueva puede mover fondos. Escribe tu contraseña para volver a cifrar la clave nueva.',
    password: 'Contraseña',
    go: 'Generar clave nueva y rotar',
    running: 'Rotando…',
    wrong: 'Contraseña incorrecta.',
    verified: 'La cuenta ya tiene la clave nueva (leída de vuelta de la cadena).',
  },
  rotateStages: {
    payload: 'Esta vez la llamada a aprobar es rotate_key sobre tu propia cuenta, con la clave pública nueva. Rigen el mismo nonce y la misma caducidad, así que esta firma solo puede cambiar la clave una vez y nada más.',
    settled: 'Liquidada. La cuenta comprobó la clave antigua por última vez y guardó la nueva. Las firmas de la clave antigua ahora se rechazan, igual que las de un atacante.',
  },  agentStages: {
    addPayload: 'Esta vez la llamada a aprobar es add_session sobre tu propia cuenta: la clave pública del agente y los límites que revisaste. La firma tu clave principal; la del agente nunca podría.',
    addSettled: 'Liquidada. La clave del agente ya existe con exactamente estos límites. La propia cuenta comprueba contra ellos cada pago que firme.',
    revokePayload: 'La llamada a aprobar es revoke_session sobre tu propia cuenta. La firma tu clave principal.',
    revokeSettled: 'Liquidada. La clave del agente ya no existe; todo lo que firme a partir de ahora se rechaza.',
  },
  agents: {
    tab: 'Agentes',
    title: 'Claves para agentes de IA',
    lead: 'Da a un agente su propia clave poscuántica con límites que impone la propia cuenta: un activo, un máximo por pago, un presupuesto por periodo, destinatarios opcionales y una caducidad. Tu clave principal se queda contigo; el agente nunca puede cambiar sus límites, tu clave ni el código de la cuenta.',
    none: 'Aún no hay claves de agente.',
    create: 'Nueva clave de agente',
    label: 'Nombre',
    labelHint: 'Solo para ti, p. ej. «agente de investigación»',
    asset: 'Activo que puede gastar',
    recipients: 'Destinatarios permitidos',
    recipientsHint: 'Añádelos de uno en uno. Si no hay ninguno, el agente puede pagar a cualquiera.',
    recipientPlaceholder: 'Dirección G… o C…',
    addRecipient: 'Añadir',
    removeRecipient: 'Quitar',
    recipientBad: 'No es una dirección G… o C… de Stellar.',
    recipientDup: 'Esa dirección ya está en la lista.',
    recipientMax: 'La cuenta admite como máximo 16 destinatarios.',
    recipientCount: (n) => `${n} de 16`,
    anyWarning: 'Cualquier destinatario: el agente podría pagar a cualquiera, dentro de sus límites.',
    maxPerPayment: 'Máximo por pago',
    budget: 'Presupuesto por periodo',
    window: 'Periodo',
    windows: { hour: '1 hora', day: '1 día', week: '1 semana' },
    windowsEvery: { hour: 'hora', day: 'día', week: 'semana' },
    expiry: 'La clave caduca tras',
    expiries: { day: '1 día', week: '7 días', month: '30 días' },
    review: 'Revisar límites',
    reviewTitle: 'Aprueba estos límites',
    summary: ({ label, max, budget, asset, window, to, until }) =>
      `«${label}» puede gastar como mucho ${max} ${asset} por pago y ${budget} ${asset} cada ${window}, ${to}, hasta el ${until}.`,
    cannot: 'Nunca podrá cambiar estos límites, crear otras claves, rotar tu clave ni actualizar la cuenta.',
    approve: 'Apruebo estos límites',
    sign: 'Firmar con mi clave principal',
    back: 'Volver',
    issuedTitle: 'Da esta clave a tu agente',
    issuedLead: 'Es la única vez que se muestra. Guárdala donde corre el agente (por ejemplo ~/.config/qustody/agent-session.seed, con permisos 0600). Quien la tenga puede gastar dentro de estos límites, y nada más.',
    agentKey: 'Clave del agente (semilla de 32 bytes)',
    download: 'Descargar fichero de clave',
    config: 'Configuración del servidor MCP',
    done: 'Hecho',
    available: 'disponible ahora',
    expiresIn: 'caduca en',
    expired: 'caducada',
    revoke: 'Revocar',
    revoked: 'Revocada o caducada',
    anyone: 'a cualquier destinatario',
    onlyTo: 'solo a',
    invalid: 'Revisa las cantidades: positivas, y el máximo no mayor que el presupuesto. Los destinatarios deben ser direcciones de Stellar.',
  },

  tips: {
    copy: 'Copia al portapapeles la dirección C… completa de esta cuenta.',
    send: 'Abre el formulario de envío. Firmas con tu clave ML-DSA y ves cada etapa en la cadena.',
    sendLocked: 'Primero activa la cuenta: hasta entonces no puede firmar envíos.',
    activate: 'Despliega tu smart account con la factoría. Su dirección la fijó tu clave antes de existir.',
    receive: 'Muestra la dirección para compartir. Cualquiera puede ingresar XLM o USDC.',
    agents: 'Da a un agente de IA su propia clave con límites que aplica la cuenta: por pago, por periodo, destinatarios y caducidad.',
    rotate: 'Cambia la clave ML-DSA de la misma cuenta. La antigua deja de valer en cuanto se liquida.',
    getXlm: 'Pide al friendbot de testnet 10.000 XLM de prueba gratis. Solo es dinero de prueba.',
    watch: 'Abre la vista paso a paso de cómo se construye y se comprueba una firma, con datos reales.',
    tour: 'Un recorrido guiado y corto por la wallet.',
    next: 'Deja avanzar el proceso a la siguiente etapa y vuelve a pausar.',
    runAll: 'Deja correr el resto de etapas sin pausas.',
    attacker: 'Firma con otra clave, como alguien que no tiene la tuya. La cuenta la rechaza.',
    stage: 'Vuelve a esta etapa para leerla otra vez.',
    addRecipient: 'Añade esta dirección a la lista. El agente solo podrá pagar a las direcciones de la lista.',
    approve: 'Tienes que aprobar los límites antes de que tu clave principal los firme.',
    revoke: 'Firma revoke_session con tu clave principal. La clave del agente deja de valer al momento.',
  },
  tour: {
    open: 'Guía',
    next: 'Siguiente',
    back: 'Atrás',
    skip: 'Saltar',
    finish: 'Terminar',
    count: (i, n) => `${i} de ${n}`,
    steps: {
      create: { title: 'Aquí nace tu clave', body: 'Elige una contraseña y el navegador genera una clave ML-DSA-65. Nunca sale de este dispositivo.' },
      langs: { title: 'Inglés o español', body: 'Cambia de idioma cuando quieras; no cambia nada más.' },
      specimen: { title: 'Una roseta por clave', body: 'Cada clave graba su propio guilloché, como un billete. Esta es de muestra hasta que tengas la tuya.' },
      journey: { title: 'Dónde estás', body: 'Tu cuenta va de la clave al primer pago. La barra marca lo hecho, lo siguiente y lo que se está ejecutando ahora mismo.' },
      balance: { title: 'Saldos y dirección', body: 'XLM y USDC de la smart account. Su dirección empieza por C porque es un contrato, no una cuenta G clásica.' },
      primary: { title: 'Activar y después enviar', body: 'Activar despliega la cuenta; después este botón envía XLM o USDC firmados con ML-DSA.' },
      receive: { title: 'Recibir', body: 'La dirección para compartir. Para recibir no hace falta tu firma.' },
      agents: { title: 'Claves para agentes de IA', body: 'Da a un agente una clave con límites que aplica la propia cuenta. Tú los apruebas, tu clave principal los firma y puedes revocarla.' },
      rotate: { title: 'Rotar la clave', body: 'Cambia la clave ML-DSA y conserva la dirección y los fondos.' },
      fund: { title: 'Dinero de prueba', body: 'XLM de testnet del friendbot, para pagar comisiones y probar envíos.' },
      watch: { title: 'Mira cómo firma', body: 'Cada operación abre una vista paso a paso: payload, firma ML-DSA, comprobación en la cadena y liquidación.' },
      rosette: { title: 'Tu roseta', body: 'Dibujada a partir de tu clave pública. Hace un barrido mientras firmas y una onda cuando responde la cadena.' },
      help: { title: 'Ayuda al pasar el ratón', body: 'Deja el puntero sobre cualquier botón, o llega con el teclado, para ver qué hace. Esta guía está siempre aquí.' },
    },
  },
  journey: {
    label: 'Progreso de la cuenta',
    steps: { key: 'Clave', fund: 'Fondos', activate: 'Activar', move: 'Primer envío' },
    now: 'Siguiente',
    ready: 'Cuenta lista',
    running: { fund: 'Pidiendo fondos al friendbot', activate: 'Desplegando la cuenta', send: 'Envío', rotate: 'Rotación de clave', agent: 'Clave de agente' },
  },
  lattice: {
    pk: 'Cuadrícula con los 1952 bytes de la clave pública ML-DSA-65',
    sig: 'Cuadrícula con los bytes de la firma ML-DSA-65',
  },
  plug: {
    agent: 'Agente',
    wallet: 'Tu cuenta',
    idle: 'Sin conectar',
    connecting: 'Propone límites',
    authorizing: 'Tu clave firma los límites',
    authorized: 'Conectado con límites',
    revoked: 'Desconectado',
  },
  getXlm: 'Recibir 10.000 XLM de prueba',
  activate: 'Activar cuenta',
  activating: 'Activando…',
  funding: 'Recibiendo…',
  watch: 'Ver cómo firma',
  create: {
    title: 'Crea una wallet poscuántica',
    lead: 'Tu navegador genera una clave ML-DSA. Nunca sale de este dispositivo; la contraseña la cifra aquí.',
    password: 'Contraseña',
    repeat: 'Repite la contraseña',
    mismatch: 'Las contraseñas no coinciden.',
    tooShort: 'Usa al menos 10 caracteres.',
    go: 'Generar clave',
    restore: 'Tengo una semilla de recuperación',
    seedLabel: 'Semilla de recuperación (64 caracteres hex)',
    restoreGo: 'Recuperar wallet',
    backupTitle: 'Apunta tu semilla de recuperación',
    backupLead: 'Estos 32 bytes son la única llave de tu cuenta. Quien los tenga puede mover tus fondos; sin ellos, nadie puede recuperarla. En testnet es práctica.',
    backupDone: 'Ya la he guardado',
    continue: 'Continuar',
    accountLabel: 'Dirección de la cuenta (solo si rotaste la clave)',
    backupAddress: 'Dirección de la cuenta',
    rotatedTitle: 'Apunta tu nueva semilla de recuperación',
    rotatedLead: 'Tu cuenta ahora obedece a esta clave nueva. Guarda juntas la semilla y la dirección: tras una rotación, la dirección ya no se deduce de la clave.',
  },
  unlock: {
    title: 'Desbloquea tu wallet',
    password: 'Contraseña',
    go: 'Desbloquear',
    wrong: 'Contraseña incorrecta.',
    forget: 'Quitar la wallet de este dispositivo',
    forgetConfirm: 'Esto borra la clave cifrada de este navegador. Sin la semilla de recuperación, la cuenta se pierde. ¿Seguir?',
  },
  sendForm: {
    asset: 'Activo',
    to: 'Destino (G… o C…)',
    amount: 'Cantidad',
    go: 'Firmar y enviar',
    attacker: 'Probar como atacante',
    attackerHint: 'Firma con otra clave ML-DSA, como haría alguien que no tiene la tuya. La red la rechaza y no se gasta comisión.',
  },
  process: {
    title: 'Qué acaba de pasar, paso a paso',
    lead: 'Cada número viene de la transacción que estás haciendo, en la testnet de Stellar.',
    stepMode: 'Paso a paso',
    next: 'Siguiente paso',
    runAll: 'Ir hasta el final',
    done: 'Liquidada en Stellar',
    rejected: 'Rechazada por la cuenta',
    rejectedBody: 'La firma es ML-DSA válida, pero no de la clave de esta cuenta. __check_auth la rechazó y la transferencia nunca llegó al ledger.',
    again: 'Cerrar',
    rejectedWhy: 'No se gastó comisión: la red rechazó la autorización al simularla, antes de enviar ninguna transacción.',
    sample: 'Cada clave dibuja su propia roseta. La tuya aparece al generarla.',
  },
  stages: [
    {
      title: 'Una clave que nace en tu navegador',
      short: 'Clave',
      body: 'Una semilla aleatoria de 32 bytes se convierte en un par de claves ML-DSA-65 (FIPS 204). La parte pública ocupa 1952 bytes, 61 veces los 32 de la clave Ed25519 que hay detrás de cada dirección G….',
      why: 'ML-DSA se basa en problemas de retículos que, por lo que se sabe, un ordenador cuántico no resuelve. Ed25519 sí cae: el algoritmo de Shor sacaría su clave privada de la pública.',
    },
    {
      title: 'Una cuenta que solo obedece a esa clave',
      short: 'Cuenta',
      body: 'El contrato factoría despliega una smart account de Soroban con tu clave pública. Su dirección sale de la propia clave, así que se conocía antes de que la cuenta existiera.',
      why: 'Sin administrador, sin dirección de recuperación, sin firmante Ed25519. Hasta cambiar la clave o el código exige una firma de la clave ML-DSA actual.',
    },
    {
      title: 'Exactamente lo que autorizas',
      short: 'Payload',
      body: 'La red indica qué llamadas necesitan tu permiso: aquí, el contrato del token (XLM o USDC) sacando fondos de tu cuenta. Esa llamada, el identificador de red, un nonce de un solo uso y un ledger de caducidad se resumen en 32 bytes.',
      why: 'La firma cubre ese hash y nada más: no se puede repetir en otra red, reutilizar cuando caduca ni torcer hacia otra cantidad u otro destino.',
    },
    {
      title: 'Firmado con ML-DSA',
      short: 'Firma',
      body: 'Tu navegador firma los 32 bytes, seguidos de la dirección de esta cuenta, con la clave ML-DSA y el contexto "qustody/auth/v2". El resultado ocupa 3309 bytes, frente a 64 de una firma clásica.',
      why: 'La dirección ata la firma a esta cuenta aunque la misma clave controlara otra, y gracias al contexto una firma que esta clave haga para otra cosa no puede hacerse pasar por una autorización de Qustody.',
    },
    {
      title: 'Verificado en la cadena',
      short: 'Verificación',
      body: 'El __check_auth de la cuenta ejecuta la verificación ML-DSA que el Protocolo 30 (CAP-87) añadió a Soroban como función nativa. Clave, payload o contexto equivocados: la transferencia se para aquí.',
      why: 'La comprobación corre en todos los validadores, dentro de la transacción, por unos pocos millones de instrucciones de un presupuesto de 400 millones.',
    },
    {
      title: 'Liquidada',
      short: 'Liquidada',
      body: 'Un relayer (OpenZeppelin Channels) envió la transacción y pagó la comisión de red. Nunca tuvo poder sobre tus fondos: transportó una firma que no podía fabricar.',
      why: 'La transacción es pública. Ábrela en el explorador y comprueba cada valor de arriba.',
    },
  ],
  meters: {
    size: 'Tamaño',
    vsClassic: 'frente a la clásica',
    context: 'Contexto',
    next: 'Siguiente',
    instructions: 'Instrucciones',
    ofLimit: 'del límite por transacción',
    fee: 'Comisión cobrada',
    signedIn: 'Firmado en',
    expires: 'Válida hasta el ledger',
    nonce: 'Nonce',
    networkId: 'Id. de red',
    calls: 'Llamada a autorizar',
    payload: 'Payload (SHA-256)',
    txHash: 'Transacción',
    explorer: 'Abrir en el explorador',
  },
  bars: {
    classicKey: 'Clave pública Ed25519',
    pqKey: 'Clave pública ML-DSA-65',
    classicSig: 'Firma Ed25519',
    pqSig: 'Firma ML-DSA-65',
  },
  errors: {
    generic: 'Algo ha fallado:',
    relay: 'El relayer no aceptó la transacción. Prueba otra vez en un minuto.',
    balance: 'No hay saldo suficiente para esa cantidad.',
    trustline: 'Esa cuenta G… no tiene trustline de este activo, así que no puede recibirlo. Las direcciones de contrato (C…) no la necesitan.',
  },
};

export const COPY: Record<Lang, Copy> = { en, es };
export type { Copy };
