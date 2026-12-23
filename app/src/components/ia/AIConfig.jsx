// ⚙️ Sexta-Feira: configuração (chave e modelo do Gemini, voz da Microsoft, memória da mesa). Saiu de AISubComponents.jsx (que reexporta).
import { montarFichaDaPasta, notaServe, MAX_NOTAS_PASTA } from '../../core/pastaFicha';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAIForm } from './AIFormContext';
import { MODELO_GEMINI_PADRAO } from '../../core/sextaFeira';
import { falar, testarVozAzure } from '../../services/falaSexta';
import { normalizarRegiaoAzure } from '../../core/vozAzure';
import { gravarConfigPessoal, descreverOrigem, mesaEmpresta, donoDaChave } from '../../core/chavesSexta';
import { lerConfig } from '../../core/configuracoes';
import { listarModelosGemini } from '../../services/sextaFeiraIA';
import { FALLBACK } from './fallbackIA';
import useStore from '../../stores/useStore';
import { montarPromptMecanica, montarPromptTodas } from '../../core/mecanicasPedidas';
import { indiceDaReferencia, resumoDaReferencia, normalizarAbas, chaveAba, abasEncontradas, MAX_TITULO_ABA, MAX_FICHA_REFERENCIA, MAX_FATO_MEMORIA } from '../../core/fichaReferencia';

export function AIConfig() {
    const ctx = useAIForm();
    // A chave da MESA (do Mestre). A chave própria de cada um fica em ChavePessoalConfig.
    const configAtual = ctx?.sextaFeiraConfigMesa;
    const [chave, setChave] = useState(configAtual?.chaveGemini || '');
    const [modelo, setModelo] = useState(configAtual?.modelo || MODELO_GEMINI_PADRAO);
    const [mostrarChave, setMostrarChave] = useState(false);
    const [status, setStatus] = useState('');
    const [modelos, setModelos] = useState([]);
    const [testando, setTestando] = useState(false);

    useEffect(() => {
        setChave(configAtual?.chaveGemini || '');
        setModelo(configAtual?.modelo || MODELO_GEMINI_PADRAO);
    }, [configAtual?.chaveGemini, configAtual?.modelo]);

    if (!ctx) return FALLBACK;
    // Jogador: a própria chave, a ficha de referência e os pedidos (a chave da mesa é do Mestre).
    if (!ctx.isMestre) return <div className="def-box sexta-config"><ChavePessoalConfig /><FichaReferenciaConfig /><MecanicasPedidasConfig /></div>;

    const salvar = async (novaChave) => {
        setStatus('Salvando...');
        try {
            await ctx.salvarConfigSextaFeira({ chaveGemini: novaChave, modelo });
            setStatus(novaChave.trim() ? '✅ Configuração salva. Você usa esta chave; os jogadores, só se você emprestar.' : '🗑️ Chave removida. Quem não tem a própria chave fica sem a Sexta-Feira.');
        } catch (e) {
            const negado = String(e?.code || e?.message || '').toLowerCase().includes('permission');
            setStatus(negado
                ? '❌ O banco recusou a gravação (regras do Realtime Database). Libere o nó "sextaFeira" dentro de mesas/$mesaId nas Regras do Firebase.'
                : `❌ Não foi possível salvar (${e?.message || 'erro desconhecido'}).`);
        }
    };

    const testarChave = async () => {
        setTestando(true);
        setStatus('Testando a chave...');
        try {
            const lista = await listarModelosGemini({ chave: chave.trim() });
            setModelos(lista);
            setStatus(lista.length
                ? `✅ Chave válida. ${lista.length} modelo(s) disponível(is): escolha um na lista e salve.`
                : '⚠️ A chave respondeu, mas não listou nenhum modelo de texto.');
        } catch (e) {
            setModelos([]);
            setStatus(`❌ ${e?.message || 'Não foi possível testar a chave.'}`);
        } finally {
            setTestando(false);
        }
    };

    return (
        <div className="def-box sexta-config">
            <h3 className="sexta-config-titulo">⚙️ Configuração da Sexta-Feira</h3>
            <p className="sexta-config-texto">
                A Sexta-Feira usa o Gemini direto do navegador com uma <strong>chave gratuita</strong> do Google AI Studio.
                Sem faturamento no projeto dessa chave, o uso nunca gera cobrança: ao passar do limite gratuito ela só pausa até a cota renovar.
            </p>
            <ol className="sexta-config-passos">
                <li>Com uma <strong>conta Google pessoal (@gmail.com)</strong>, acesse <strong>aistudio.google.com</strong> e clique em <strong>Get API key</strong> → <strong>Create API key</strong>. Contas de empresa/escola costumam bloquear chaves.</li>
                <li>No AI Studio, confira se a chave está no plano <strong>Free (gratuito)</strong>, sem faturamento vinculado.</li>
                <li>Cole a chave abaixo, clique em <strong>Testar chave</strong>, escolha o modelo e salve. Esta é a chave da <strong>mesa</strong>: você sempre usa; os jogadores só se você emprestar (abaixo). Cada um pode pôr a própria em <strong>🔑 Sua chave</strong>.</li>
            </ol>
            <label className="sexta-config-campo">
                <span>Chave do Gemini</span>
                <div className="sexta-config-linha">
                    <input className="input-neon" type={mostrarChave ? 'text' : 'password'} value={chave} onChange={e => setChave(e.target.value)} placeholder="AIza..." autoComplete="off" spellCheck={false} />
                    <button type="button" className="btn-neon sexta-config-btn-icone" onClick={() => setMostrarChave(v => !v)} title={mostrarChave ? 'Esconder chave' : 'Mostrar chave'}>{mostrarChave ? '🙈' : '👁️'}</button>
                    <button type="button" className="btn-neon btn-blue sexta-config-btn-icone" onClick={testarChave} disabled={!chave.trim() || testando}>{testando ? '...' : '🔍 Testar chave'}</button>
                </div>
            </label>
            <label className="sexta-config-campo">
                <span>Modelo</span>
                {modelos.length > 0 ? (
                    <select className="input-neon" value={modelo} onChange={e => setModelo(e.target.value)}>
                        {!modelos.some(m => m.id === modelo) && <option value={modelo}>{modelo} (atual)</option>}
                        {modelos.map(m => <option key={m.id} value={m.id}>{m.nome} — {m.id}</option>)}
                    </select>
                ) : (
                    <input className="input-neon" type="text" value={modelo} onChange={e => setModelo(e.target.value)} placeholder={MODELO_GEMINI_PADRAO} spellCheck={false} />
                )}
            </label>
            <div className="sexta-config-linha">
                <button type="button" className="btn-neon btn-green" onClick={() => salvar(chave)} disabled={!chave.trim()}>💾 Salvar</button>
                {configAtual?.chaveGemini && (
                    <button type="button" className="btn-neon btn-red" onClick={async () => { if (await ctx.dialogos.confirmar({ titulo: '🗑️ Remover chave', mensagem: 'Remover a chave da mesa? Quem não tem a própria chave fica sem a Sexta-Feira.', textoConfirmar: 'Remover', perigo: true })) { setChave(''); salvar(''); } }}>🗑️ Remover chave</button>
                )}
            </div>
            {status && <p className="sexta-config-status">{status}</p>}
            <EmprestimoChaveConfig />
            <VozAzureConfig />
            <ChavePessoalConfig />
            <FichaReferenciaConfig />
            <MecanicasPedidasConfig />
            <MemoriaMesaConfig />
            <p className="sexta-config-aviso">⚠️ A chave da mesa fica guardada na mesa: mesmo sem empréstimo, quem souber mexer no banco consegue lê-la. Use uma chave só para isto. Se desconfiar de abuso, apague a chave no AI Studio, crie outra e salve aqui.</p>
        </div>
    );
}

// 🔑 Chave PRÓPRIA (core/chavesSexta.js): Gemini e voz de quem está jogando, guardadas só neste navegador.
// Vem antes da chave da mesa; assim cada um gasta a própria cota.
function ChavePessoalConfig() {
    const ctx = useAIForm();
    const dono = useStore(s => donoDaChave(s.userLogado, s.meuNome));
    const pessoal = useStore(s => s.sextaFeiraConfigPessoal);
    const vale = useStore(s => s.sextaFeiraConfig);
    const mesa = useStore(s => s.sextaFeiraConfigMesa);
    const souMestre = useStore(s => s.souMestreReal);
    const setPessoal = useStore(s => s.setSextaFeiraConfigPessoal);
    const [chave, setChave] = useState(pessoal?.chaveGemini || '');
    const [modelo, setModelo] = useState(pessoal?.modelo || MODELO_GEMINI_PADRAO);
    const [chaveAzure, setChaveAzure] = useState(pessoal?.chaveAzure || '');
    const [regiao, setRegiao] = useState(pessoal?.regiaoAzure || '');
    const [mostrar, setMostrar] = useState(false);
    const [modelos, setModelos] = useState([]);
    const [status, setStatus] = useState('');
    const [testando, setTestando] = useState('');

    // Trocou de conta (ou a chave mudou em outra aba): os campos mostram a chave guardada, não o que estava digitado.
    useEffect(() => {
        setChave(pessoal?.chaveGemini || '');
        setModelo(pessoal?.modelo || MODELO_GEMINI_PADRAO);
        setChaveAzure(pessoal?.chaveAzure || '');
        setRegiao(pessoal?.regiaoAzure || '');
    }, [dono, pessoal?.chaveGemini, pessoal?.modelo, pessoal?.chaveAzure, pessoal?.regiaoAzure]);

    const regiaoNormal = normalizarRegiaoAzure(regiao);
    const azureIncompleto = !!chaveAzure.trim() && !regiaoNormal;

    const testarChave = useCallback(async () => {
        setTestando('gemini');
        setStatus('Testando a chave...');
        try {
            const lista = await listarModelosGemini({ chave: chave.trim() });
            setModelos(lista);
            setStatus(lista.length ? `✅ Chave válida. ${lista.length} modelo(s): escolha um e salve.` : '⚠️ A chave respondeu, mas não listou nenhum modelo de texto.');
        } catch (e) {
            setModelos([]);
            setStatus(`❌ ${e?.message || 'Não foi possível testar a chave.'}`);
        } finally {
            setTestando('');
        }
    }, [chave]);

    const testarVoz = useCallback(async () => {
        setTestando('voz');
        setStatus('Testando a voz...');
        try {
            const r = await testarVozAzure({ chave: chaveAzure, regiao, voz: lerConfig().vozAzureNome });
            setStatus(r.ok ? '✅ Funcionou! Se ouviu a voz, é só salvar.' : `❌ ${r.erro}`);
        } finally {
            setTestando('');
        }
    }, [chaveAzure, regiao]);

    const guardar = useCallback((config, aviso) => {
        if (!dono) { setStatus('❌ Entre com seu nick antes de guardar a chave.'); return; }
        const r = gravarConfigPessoal(dono, config);
        if (r && r.erro) { setStatus('❌ O navegador não deixou mexer na chave guardada (modo privado?).'); return; }
        setPessoal(r);
        setStatus(aviso);
    }, [dono, setPessoal]);

    const salvar = () => {
        if (azureIncompleto) { setStatus('❌ Confira a região da voz (ex.: brazilsouth).'); return; }
        guardar({ chaveGemini: chave, modelo, chaveAzure, regiaoAzure: regiaoNormal || '' }, '✅ Sua chave foi guardada neste navegador.');
    };
    const remover = async () => {
        const ok = await ctx?.dialogos?.confirmar?.({ titulo: '🗑️ Remover sua chave', mensagem: 'Tirar a sua chave (Gemini e voz) deste navegador?', textoConfirmar: 'Remover', perigo: true });
        if (!ok) return;
        guardar({}, '🗑️ Sua chave saiu deste navegador.');
    };

    const semMesa = !souMestre && !mesaEmpresta(mesa);
    return (
        <div className="sexta-chave-pessoal">
            <h3 className="sexta-config-titulo">🔑 Sua chave</h3>
            <p className="sexta-config-texto">
                Ponha a sua chave <strong>gratuita</strong> do Gemini (e, se quiser, a da voz) para a Sexta-Feira gastar a <strong>sua</strong> cota.
                Ela fica só <strong>neste navegador</strong>, na sua conta (vale para todos os seus personagens): ninguém da mesa consegue ler. Em outro aparelho, cole de novo.
            </p>
            <p className="sexta-config-status">
                Agora: Gemini — {descreverOrigem(vale?.origemGemini)} · Voz — {descreverOrigem(vale?.origemAzure)}
                {semMesa && !vale?.chaveGemini ? ' (o Mestre não está emprestando a chave da mesa)' : ''}
            </p>
            <details className="sexta-chave-ajuda">
                <summary>Como pegar as chaves grátis</summary>
                <ol className="sexta-config-passos">
                    <li><strong>Gemini:</strong> com uma conta Google pessoal, abra <strong>aistudio.google.com</strong> → <strong>Get API key</strong> → <strong>Create API key</strong>. Confira se está no plano <strong>Free</strong> (sem faturamento).</li>
                    <li><strong>Voz (opcional):</strong> em <strong>portal.azure.com</strong>, crie <strong>Serviços de Fala</strong> no preço <strong>Free F0</strong> e copie a <strong>Chave 1</strong> e a <strong>Região</strong>.</li>
                </ol>
            </details>
            <label className="sexta-config-campo">
                <span>Sua chave do Gemini</span>
                <div className="sexta-config-linha">
                    <input className="input-neon" type={mostrar ? 'text' : 'password'} aria-label="Sua chave do Gemini" value={chave} onChange={e => setChave(e.target.value)} placeholder="AIza..." autoComplete="off" spellCheck={false} />
                    <button type="button" className="btn-neon sexta-config-btn-icone" onClick={() => setMostrar(v => !v)} title={mostrar ? 'Esconder minhas chaves' : 'Mostrar minhas chaves'}>{mostrar ? '🙈' : '👁️'}</button>
                    <button type="button" className="btn-neon btn-blue sexta-config-btn-icone" onClick={testarChave} disabled={!chave.trim() || !!testando}>{testando === 'gemini' ? '...' : '🔍 Testar minha chave'}</button>
                </div>
            </label>
            <label className="sexta-config-campo">
                <span>Modelo</span>
                {modelos.length > 0 ? (
                    <select className="input-neon" aria-label="Seu modelo" value={modelo} onChange={e => setModelo(e.target.value)}>
                        {!modelos.some(m => m.id === modelo) && <option value={modelo}>{modelo} (atual)</option>}
                        {modelos.map(m => <option key={m.id} value={m.id}>{m.nome} — {m.id}</option>)}
                    </select>
                ) : (
                    <input className="input-neon" type="text" aria-label="Seu modelo" value={modelo} onChange={e => setModelo(e.target.value)} placeholder={MODELO_GEMINI_PADRAO} spellCheck={false} />
                )}
            </label>
            <label className="sexta-config-campo">
                <span>Sua chave da voz (Azure, opcional)</span>
                <div className="sexta-config-linha">
                    <input className="input-neon" type={mostrar ? 'text' : 'password'} aria-label="Sua chave do Azure" value={chaveAzure} onChange={e => setChaveAzure(e.target.value)} placeholder="Chave 1 do recurso de Fala" autoComplete="off" spellCheck={false} />
                    <input className="input-neon sexta-chave-regiao" type="text" aria-label="Sua região do Azure" value={regiao} onChange={e => setRegiao(e.target.value)} placeholder="região (ex.: brazilsouth)" spellCheck={false} />
                    <button type="button" className="btn-neon btn-blue sexta-config-btn-icone" onClick={testarVoz} disabled={!chaveAzure.trim() || !regiaoNormal || !!testando}>{testando === 'voz' ? '...' : '🔊 Testar minha voz'}</button>
                </div>
            </label>
            <div className="sexta-config-linha">
                <button type="button" className="btn-neon btn-green" onClick={salvar} disabled={!chave.trim() && !chaveAzure.trim()}>💾 Guardar minha chave</button>
                {pessoal && <button type="button" className="btn-neon btn-red" onClick={remover}>🗑️ Remover minha chave</button>}
            </div>
            {status && <p className="sexta-config-status">{status}</p>}
        </div>
    );
}

// 🤝 O Mestre empresta (ou não) a chave da mesa para quem não pôs a própria.
function EmprestimoChaveConfig() {
    const ctx = useAIForm();
    const mesa = ctx?.sextaFeiraConfigMesa;
    const [status, setStatus] = useState('');
    if (!ctx || !mesa || (!mesa.chaveGemini && !mesa.chaveAzure)) return null;
    const ligado = mesaEmpresta(mesa);
    const alternar = async (e) => {
        const valor = e.target.checked;
        try {
            const ok = await ctx.salvarEmprestimoSexta?.(valor);
            setStatus(ok ? (valor ? '🤝 Quem não tem chave própria usa a da mesa.' : '🔒 Só quem tem a própria chave usa a Sexta-Feira (você continua usando a da mesa).') : '❌ Não foi possível salvar.');
        } catch (err) {
            setStatus(`❌ Não foi possível salvar (${err?.message || 'erro desconhecido'}).`);
        }
    };
    return (
        <div className="sexta-config-campo">
            <label><input type="checkbox" checked={ligado} onChange={alternar} /> 🤝 Emprestar a chave da mesa (Gemini e voz) para quem não pôs a própria</label>
            {status && <p className="sexta-config-status">{status}</p>}
        </div>
    );
}

// 🎙️ Voz natural da Microsoft (Azure Speech, plano gratuito F0): as vozes "Natural" do Edge em qualquer navegador e no
// app desktop. Chave + região gravadas na config da mesa; cada jogador escolhe a voz nas Configurações.
function VozAzureConfig() {
    const ctx = useAIForm();
    const configAtual = ctx?.sextaFeiraConfigMesa;
    const [chave, setChave] = useState(configAtual?.chaveAzure || '');
    const [regiao, setRegiao] = useState(configAtual?.regiaoAzure || '');
    const [mostrar, setMostrar] = useState(false);
    const [status, setStatus] = useState('');
    const [testando, setTestando] = useState(false);

    useEffect(() => {
        setChave(configAtual?.chaveAzure || '');
        setRegiao(configAtual?.regiaoAzure || '');
    }, [configAtual?.chaveAzure, configAtual?.regiaoAzure]);

    const testar = useCallback(async () => {
        setTestando(true);
        setStatus('Testando a voz...');
        try {
            const r = await testarVozAzure({ chave, regiao, voz: lerConfig().vozAzureNome });
            setStatus(r.ok ? '✅ Funcionou! Se ouviu a voz, é só salvar.' : `❌ ${r.erro}`);
        } finally {
            setTestando(false);
        }
    }, [chave, regiao]);

    const salvarVozAzure = ctx?.salvarVozAzureSexta;
    const salvar = useCallback(async (novaChave, novaRegiao) => {
        setStatus('Salvando...');
        try {
            const ok = await salvarVozAzure?.({ chaveAzure: novaChave, regiaoAzure: novaRegiao });
            if (!ok) { setStatus('❌ Não foi possível salvar (confira a região; só o Mestre conectado à mesa pode salvar).'); return; }
            setStatus(novaChave.trim() ? '✅ Voz natural salva para a mesa (jogadores só se você emprestar).' : '🗑️ Voz natural removida.');
        } catch (e) {
            setStatus(`❌ Não foi possível salvar (${e?.message || 'erro desconhecido'}).`);
        }
    }, [salvarVozAzure]);

    const confirmarDialogo = ctx?.dialogos?.confirmar;
    const remover = useCallback(async () => {
        const ok = await confirmarDialogo?.({ titulo: '🗑️ Remover voz natural', mensagem: 'Remover a chave do Azure? A Sexta volta a falar com o Gemini ou com a voz do navegador.', textoConfirmar: 'Remover', perigo: true });
        if (!ok) return;
        setChave('');
        setRegiao('');
        salvar('', '');
    }, [confirmarDialogo, salvar]);

    if (!ctx) return null;
    const regiaoOk = !!normalizarRegiaoAzure(regiao);

    return (
        <div className="sexta-voz-azure">
            <h4 className="sexta-config-titulo">🎙️ Voz natural (Microsoft Azure)</h4>
            <p className="sexta-config-texto">
                As mesmas vozes "Natural" do Edge (Francisca, Thalita...), mas funcionando no Chrome e no app desktop.
                No plano <strong>Gratuito (F0)</strong> são 500 mil caracteres por mês sem cobrança: se a cota acabar, ela só cai para outra voz até o mês virar.
            </p>
            <ol className="sexta-config-passos">
                <li>Acesse <strong>portal.azure.com</strong> e crie uma conta gratuita (a Microsoft pode pedir um cartão só para confirmar a identidade).</li>
                <li>Procure <strong>Serviços de Fala</strong> (Speech services) → <strong>Criar</strong>. Em <strong>Tipo de preço</strong>, escolha <strong>Free F0</strong>. Região sugerida: <strong>Brazil South</strong>.</li>
                <li>Abra o recurso → <strong>Chaves e Ponto de Extremidade</strong>. Copie a <strong>Chave 1</strong> e a <strong>Local/Região</strong>, cole abaixo, teste e salve.</li>
            </ol>
            <label className="sexta-config-campo">
                <span>Chave do Azure</span>
                <div className="sexta-config-linha">
                    <input className="input-neon" type={mostrar ? 'text' : 'password'} value={chave} onChange={e => setChave(e.target.value)} placeholder="Chave 1 do recurso de Fala" autoComplete="off" spellCheck={false} />
                    <button type="button" className="btn-neon sexta-config-btn-icone" onClick={() => setMostrar(v => !v)} title={mostrar ? 'Esconder chave' : 'Mostrar chave'}>{mostrar ? '🙈' : '👁️'}</button>
                </div>
            </label>
            <label className="sexta-config-campo">
                <span>Região</span>
                <input className="input-neon" type="text" value={regiao} onChange={e => setRegiao(e.target.value)} placeholder="brazilsouth" spellCheck={false} />
            </label>
            <div className="sexta-config-linha">
                <button type="button" className="btn-neon btn-blue" onClick={testar} disabled={!chave.trim() || !regiaoOk || testando}>{testando ? '...' : '🔊 Testar voz'}</button>
                <button type="button" className="btn-neon btn-green" onClick={() => salvar(chave, regiao)} disabled={!chave.trim() || !regiaoOk}>💾 Guardar voz</button>
                {configAtual?.chaveAzure && (
                    <button type="button" className="btn-neon btn-red" onClick={remover}>🗑️ Remover</button>
                )}
            </div>
            {status && <p className="sexta-config-status" role="status">{status}</p>}
            <p className="sexta-config-aviso">⚠️ Use só um recurso <strong>Free F0</strong>: a chave fica legível para a mesa, e num recurso pago (S0) o uso de outra pessoa poderia gerar cobrança.</p>
        </div>
    );
}

// 📄 Ficha de referência (core/fichaReferencia.js): a ficha "de papel" inteira de um personagem, guardada na mesa.
// A Sexta-Feira só lê a seção que precisar (ler_ficha_referencia), então não pesa nas outras mensagens.
// Cada um guarda a do próprio personagem; o Mestre escolhe de quem.
// Quantas seções a lista mostra (cada uma com o botão 📂).
const MAX_SECOES_TELA = 400;
function FichaReferenciaConfig() {
    const ctx = useAIForm();
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const [alvo, setAlvo] = useState('');
    const [registro, setRegistro] = useState(null);
    const [texto, setTexto] = useState('');
    // 📂 Abas achadas no PDF do Docs aberto (core/pdfAbas.js): marcadas sozinhas ao guardar.
    // Valem só para o texto exatamente como veio do arquivo (colou outra coisa por cima: não valem mais).
    const [abasDoArquivo, setAbasDoArquivo] = useState({ texto: '', abas: [] });
    const [status, setStatus] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const nome = alvo || meuNome || '';
    // O personagem escolhido AGORA: respostas que chegam depois de trocar de personagem não mexem na tela.
    const nomeAtualRef = useRef(nome);
    nomeAtualRef.current = nome;
    const opcoes = isMestre ? [...new Set([meuNome, ...Object.keys(personagens || {})].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')) : [];
    const carregar = ctx && ctx.carregarReferencia;
    // Dividir a ficha toda é caro: só quando a ficha guardada muda (não a cada tecla no campo).
    const indiceRegistro = useMemo(() => (registro && registro.texto ? indiceDaReferencia(registro.texto, registro.abas) : []), [registro]);
    const resumoRegistro = useMemo(() => resumoDaReferencia(registro), [registro]);
    // 📂 Abas do Google Docs marcadas: salvas 600 ms depois do último clique (uma escrita só para vários cliques).
    // A lista da tela (abasMarcadas, e abasRef com a mais nova) só volta a seguir o banco quando não há nada pendente
    // nem salvando: a resposta de um salvamento antigo não apaga um clique mais novo.
    const abasGuardadas = useMemo(() => normalizarAbas(registro && registro.abas), [registro]);
    const [abasMarcadas, setAbasMarcadas] = useState([]);
    const abasRef = useRef([]);
    const pendenteAbasRef = useRef(null);
    // Salvamentos em andamento por personagem (trocar de personagem no meio não trava a lista do outro).
    const salvandoAbasRef = useRef({});
    const salvandoAbas = (quem) => (salvandoAbasRef.current[quem] || 0) > 0;
    const timerAbasRef = useRef(null);
    useEffect(() => {
        if ((pendenteAbasRef.current && pendenteAbasRef.current.nome === nomeAtualRef.current) || salvandoAbas(nomeAtualRef.current)) return;
        abasRef.current = abasGuardadas;
        setAbasMarcadas(abasGuardadas);
    }, [abasGuardadas]);
    const chavesMarcadas = useMemo(() => new Set(abasMarcadas.map(chaveAba)), [abasMarcadas]);
    // ctx por ref: salvarAbasAgora fica estável (o efeito de saída abaixo não dispara a cada render).
    const ctxRef = useRef(ctx);
    ctxRef.current = ctx;
    const salvarAbasAgora = useCallback(async () => {
        if (timerAbasRef.current) { clearTimeout(timerAbasRef.current); timerAbasRef.current = null; }
        const pendente = pendenteAbasRef.current;
        pendenteAbasRef.current = null;
        const contexto = ctxRef.current;
        if (!pendente || !contexto || typeof contexto.marcarAbasReferencia !== 'function') return;
        const quem = pendente.nome;
        salvandoAbasRef.current[quem] = (salvandoAbasRef.current[quem] || 0) + 1;
        let ok = false;
        try { ok = await contexto.marcarAbasReferencia(quem, pendente.lista); } finally { salvandoAbasRef.current[quem] -= 1; }
        if (nomeAtualRef.current !== quem) return;
        // Clicou de novo enquanto salvava: a tela já mostra a lista mais nova, que vai ser salva em seguida.
        if (pendenteAbasRef.current || salvandoAbas(quem)) return;
        if (ok) setRegistro(r => (r ? { ...r, abas: pendente.lista } : r));
        setStatus(ok
            ? (pendente.lista.length ? `📂 ${pendente.lista.length} aba${pendente.lista.length === 1 ? '' : 's'} marcada${pendente.lista.length === 1 ? '' : 's'}: a Sexta trata cada uma como uma parte separada.` : '📂 Nenhuma aba marcada.')
            : '❌ Não consegui salvar as abas.');
    }, []);
    const mudarAbas = useCallback((lista) => {
        abasRef.current = lista;
        setAbasMarcadas(lista);
        pendenteAbasRef.current = { nome: nomeAtualRef.current, lista };
        if (timerAbasRef.current) clearTimeout(timerAbasRef.current);
        timerAbasRef.current = setTimeout(salvarAbasAgora, 600);
    }, [salvarAbasAgora]);
    const alternarAba = useCallback((titulo) => {
        const chave = chaveAba(titulo);
        const atual = abasRef.current;
        mudarAbas(atual.some(t => chaveAba(t) === chave) ? atual.filter(t => chaveAba(t) !== chave) : [...atual, titulo]);
    }, [mudarAbas]);
    // Aba que não aparece na lista (o nome dela no texto não tem cara de título): digitada como está na barra do Docs.
    // Só entra se existir uma linha com esse nome na ficha (nome errado não fica marcado sem aparecer em lugar nenhum).
    const [abaDigitada, setAbaDigitada] = useState('');
    const adicionarAbaDigitada = useCallback(() => {
        const titulo = abaDigitada.trim();
        if (!titulo) return;
        if (!/\p{L}/u.test(titulo)) { setStatus('⚠️ O nome da aba precisa ter letras.'); return; }
        if (abasRef.current.some(t => chaveAba(t) === chaveAba(titulo))) { setAbaDigitada(''); return; }
        if (!registro || !abasEncontradas(registro.texto, [titulo]).length) {
            setStatus(`⚠️ Não achei uma linha "${titulo}" na ficha guardada: confira se está escrito igual ao texto.`);
            return;
        }
        setAbaDigitada('');
        mudarAbas([...abasRef.current, titulo]);
    }, [abaDigitada, registro, mudarAbas]);
    // Trocou de personagem ou fechou a tela com clique pendente: salva já (para quem era).
    useEffect(() => () => { salvarAbasAgora(); }, [nome, salvarAbasAgora]);

    useEffect(() => {
        let vivo = true;
        setRegistro(null);
        // Outro personagem: a lista de abas começa vazia até a ficha dele chegar (nunca herda as do anterior).
        abasRef.current = [];
        setAbasMarcadas([]);
        if (!nome || typeof carregar !== 'function') return undefined;
        carregar(nome).then((r) => { if (vivo) setRegistro(r || null); }).catch(() => {});
        return () => { vivo = false; };
    }, [nome, carregar]);

    // 📁 Várias notas (uma pasta do Obsidian, ou vários .md escolhidos juntos): cada nota vira uma aba (core/pastaFicha.js).
    const lerNotas = useCallback(async (arquivos) => {
        if (!arquivos.length || !ctx) return;
        setStatus(`Lendo ${arquivos.length} arquivo(s)…`);
        const dono = nomeAtualRef.current;
        try {
            const lidos = await Promise.all(arquivos.map(async (f) => {
                const caminho = f.webkitRelativePath || f.name;
                return { caminho, texto: notaServe(caminho) ? await f.text() : '' };
            }));
            if (nomeAtualRef.current !== dono) return;
            const r = montarFichaDaPasta(lidos);
            if (!r.usadas) { setStatus(`❌ Não achei notas com texto (.md ou .txt) aí.${r.naoNotas ? ' Para .pdf e .docx, abra um arquivo por vez.' : ''}`); return; }
            setTexto(r.texto);
            setAbasDoArquivo({ texto: r.texto, abas: r.abas });
            setStatus(`📁 ${r.usadas} nota(s) carregada(s), cada uma vira uma aba${r.vazias ? ` · ${r.vazias} nota(s) vazia(s) pulada(s)` : ''}${r.naoNotas ? ` · ${r.naoNotas} arquivo(s) que não são nota (.md/.txt) ficaram de fora (.pdf e .docx: um por vez)` : ''}${r.cortadas ? ` · ⚠️ ${r.cortadas} nota(s) passaram do limite de ${MAX_NOTAS_PASTA} e ficaram de fora` : ''}: confira e clique em Guardar.`);
        } catch (e) {
            if (nomeAtualRef.current === dono) setStatus('❌ Não consegui ler essas notas.');
        }
    }, [ctx]);
    const lerPasta = useCallback((evento) => {
        const arquivos = Array.from(evento.target.files || []);
        evento.target.value = '';
        lerNotas(arquivos);
    }, [lerNotas]);

    const lerArquivo = useCallback(async (evento) => {
        const todos = Array.from(evento.target.files || []);
        evento.target.value = '';
        if (todos.length > 1) { lerNotas(todos); return; }
        const arquivo = todos[0];
        if (!arquivo || !ctx) return;
        setStatus('Lendo o arquivo…');
        const dono = nomeAtualRef.current;
        try {
            const ehPdf = arquivo.type === 'application/pdf' || arquivo.name.toLowerCase().endsWith('.pdf');
            let lido = '';
            let abas = [];
            const ehDocx = arquivo.name.toLowerCase().endsWith('.docx');
            if (ehDocx && typeof ctx.lerDocxComAbas === 'function') ({ texto: lido, abas } = await ctx.lerDocxComAbas(arquivo));
            else if (ehPdf && typeof ctx.lerPdfComAbas === 'function') ({ texto: lido, abas } = await ctx.lerPdfComAbas(arquivo));
            else lido = ehPdf && typeof ctx.extrairTextoPDF === 'function' ? await ctx.extrairTextoPDF(arquivo) : await arquivo.text();
            if (nomeAtualRef.current !== dono) return;
            setTexto(lido || '');
            setAbasDoArquivo({ texto: lido || '', abas: abas || [] });
            setStatus(lido
                ? `📎 ${arquivo.name} carregado${abas && abas.length ? ` · 📂 ${abas.length} abas do Docs reconhecidas (${abas.slice(0, 4).join(', ')}${abas.length > 4 ? '…' : ''})` : ''}: confira e clique em Guardar.`
                : 'O arquivo não tem texto.');
        } catch (e) {
            if (nomeAtualRef.current === dono) setStatus('❌ Não consegui ler esse arquivo (use .docx, .pdf, .txt ou .md).');
        }
    }, [ctx, lerNotas]);
    const guardar = useCallback(async () => {
        if (!ctx || !texto.trim()) return;
        setOcupado(true);
        const abasValidas = abasDoArquivo.texto === texto ? abasDoArquivo.abas : [];
        // Abas do arquivo substituem as marcadas: um clique de aba ainda pendente não pode sobrescrever depois.
        if (abasValidas.length) {
            if (timerAbasRef.current) { clearTimeout(timerAbasRef.current); timerAbasRef.current = null; }
            pendenteAbasRef.current = null;
        }
        const r = await ctx.guardarReferencia(nome, texto, { abas: abasValidas });
        setOcupado(false);
        if (nomeAtualRef.current !== nome) return;
        if (!r || !r.ok) { setStatus(`❌ ${(r && r.erro) || 'Não consegui guardar.'}`); return; }
        setStatus(r.cortado
            ? `⚠️ Guardada, mas cortada: a ficha tem ${Number(r.tamanhoOriginal || 0).toLocaleString('pt-BR')} caracteres e o limite é ${MAX_FICHA_REFERENCIA.toLocaleString('pt-BR')}. Divida em duas partes ou tire o que não for de jogo.`
            : `✅ Ficha de referência guardada.${r.abasMarcadas ? ` 📂 ${r.abasMarcadas} abas marcadas sozinhas (dá para ajustar em "Ver as seções").` : ''}${r.abasFalharam ? ' ⚠️ Não consegui marcar as abas: marque em "Ver as seções".' : ''}`);
        setTexto('');
        setAbasDoArquivo({ texto: '', abas: [] });
        const novo = await ctx.carregarReferencia(nome);
        if (nomeAtualRef.current === nome) setRegistro(novo);
    }, [ctx, nome, texto, abasDoArquivo]);
    const remover = useCallback(async () => {
        if (!ctx || !(await ctx.dialogos.confirmar({ titulo: '🗑️ Apagar ficha de referência', mensagem: `Apagar a ficha de referência de ${nome}? A Sexta-Feira deixa de consultá-la.`, textoConfirmar: 'Apagar', perigo: true }))) return;
        // Um clique de aba pendente não pode recriar a ficha apagada (só com as abas).
        if (timerAbasRef.current) { clearTimeout(timerAbasRef.current); timerAbasRef.current = null; }
        pendenteAbasRef.current = null;
        setOcupado(true);
        const ok = await ctx.removerReferencia(nome);
        setOcupado(false);
        if (nomeAtualRef.current !== nome) return;
        setStatus(ok ? '🗑️ Apagada.' : '❌ Não consegui apagar.');
        if (ok) setRegistro(null);
    }, [ctx, nome]);

    if (!ctx || typeof ctx.guardarReferencia !== 'function' || !meuNome) return null;
    const secoes = indiceRegistro;
    return (
        <div className="sexta-referencia">
            <h4 className="sexta-config-titulo">📄 Ficha de referência</h4>
            <p className="sexta-config-texto">
                Guarde aqui a ficha inteira (o texto do Google Docs, um .docx, .pdf ou .txt). Do Docs, o melhor é Arquivo → Fazer download → Microsoft Word (.docx), escolhendo "Todas as abas": as abas são reconhecidas sozinhas. Ao contrário da Memória permanente ({MAX_FATO_MEMORIA} caracteres por fato),
                ela não é cortada e só é lida quando você pede algo "da sua ficha", por exemplo: "traz as técnicas de fogo da minha ficha, adaptadas".
            </p>
            {isMestre && opcoes.length > 1 && (
                <label className="sexta-config-campo">
                    <span>Personagem</span>
                    <select value={nome} disabled={ocupado} onChange={e => { setAlvo(e.target.value); setStatus(''); setTexto(''); setAbasDoArquivo({ texto: '', abas: [] }); }}>
                        {opcoes.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                </label>
            )}
            {registro && registro.texto ? (
                <div className="sexta-referencia-atual">
                    <span>✅ Guardada: {resumoRegistro}</span>
                    {secoes.length > 0 && (
                        <details>
                            <summary>Ver as seções{chavesMarcadas.size > 0 ? ` · 📂 ${chavesMarcadas.size} aba${chavesMarcadas.size === 1 ? '' : 's'}` : ''}</summary>
                            <p className="sexta-referencia-dica">
                                A ficha tem abas no Google Docs? Clique no 📂 das seções que são abas (as da barra lateral do Docs):
                                a Sexta passa a tratar cada aba como uma parte separada e não mistura uma com a outra.
                            </p>
                            <ul className="sexta-referencia-secoes com-abas">
                                {(() => {
                                    let dentroDeAba = false;
                                    return secoes.slice(0, MAX_SECOES_TELA).map((s, i) => {
                                        const ehAba = s.aba ? chavesMarcadas.has(chaveAba(s.titulo)) : (chavesMarcadas.has(chaveAba(s.titulo)) && !abasGuardadas.some(t => chaveAba(t) === chaveAba(s.titulo)));
                                        if (ehAba) dentroDeAba = true;
                                        return (
                                            <li key={`${i}-${s.titulo}`} className={`sexta-referencia-secao${ehAba ? ' aba' : ''}${!ehAba && dentroDeAba ? ' dentro' : ''}`}>
                                                {/\p{L}/u.test(s.titulo) ? <button type="button" className="sexta-referencia-marcar" aria-pressed={ehAba}
                                                    aria-label={ehAba ? `Desmarcar ${s.titulo} como aba` : `Marcar ${s.titulo} como aba do Docs`}
                                                    title={ehAba ? 'É uma aba do Docs (clique para desmarcar)' : 'Marcar como aba do Docs'}
                                                    onClick={() => alternarAba(s.titulo)}>📂</button> : <span className="sexta-referencia-marcar-vazio" aria-hidden />}
                                                <span className="sexta-referencia-secao-titulo">{s.titulo}</span>
                                            </li>
                                        );
                                    });
                                })()}
                                {secoes.length > MAX_SECOES_TELA && <li className="sexta-referencia-secao">+{secoes.length - MAX_SECOES_TELA} seções</li>}
                            </ul>
                            {abasMarcadas.length > 0 && (
                                <div className="sexta-referencia-abas-marcadas" role="group" aria-label="Abas marcadas">
                                    {abasMarcadas.map(t => (
                                        <button key={chaveAba(t)} type="button" className="sexta-referencia-aba-chip" onClick={() => alternarAba(t)}
                                            title="Desmarcar esta aba" aria-label={`Desmarcar a aba ${t}`}>📂 {t} <span aria-hidden>✕</span></button>
                                    ))}
                                </div>
                            )}
                            <div className="sexta-referencia-aba-nova">
                                <input type="text" value={abaDigitada} maxLength={MAX_TITULO_ABA} onChange={e => setAbaDigitada(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarAbaDigitada(); } }}
                                    placeholder="Aba que não está na lista? Digite o nome dela" aria-label="Nome de uma aba do Docs" />
                                <button type="button" className="sexta-chip-btn" disabled={!abaDigitada.trim()} onClick={adicionarAbaDigitada}>📂 Adicionar aba</button>
                            </div>
                        </details>
                    )}
                    <button type="button" className="sexta-chip-btn vermelho" disabled={ocupado} onClick={remover}>🗑️ Apagar</button>
                </div>
            ) : (
                <p className="sexta-config-texto">Nenhuma ficha guardada para {nome}.</p>
            )}
            <textarea className="sexta-referencia-texto" rows={5} value={texto} onChange={e => setTexto(e.target.value)} placeholder={registro ? 'Cole uma versão nova para substituir…' : 'Cole aqui o texto da ficha…'} aria-label="Texto da ficha de referência" />
            <div className="sexta-referencia-acoes">
                <label className="sexta-chip-btn">
                    📎 Abrir arquivo
                    <input type="file" multiple accept=".txt,.md,.markdown,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={lerArquivo} className="sexta-referencia-arquivo" />
                </label>
                <label className="sexta-chip-btn" title="Escolha a pasta (ex.: o cofre do Obsidian): cada nota .md vira uma aba da ficha. No celular, use 📎 Abrir arquivo e marque várias notas.">
                    📁 Abrir pasta (Obsidian)
                    <input type="file" webkitdirectory="" directory="" multiple onChange={lerPasta} className="sexta-referencia-arquivo" aria-label="Abrir pasta de notas" />
                </label>
                <button type="button" className="sexta-chip-btn verde" disabled={ocupado || !texto.trim()} onClick={guardar}>{ocupado ? '⏳ Guardando…' : registro ? '💾 Substituir' : '💾 Guardar'}</button>
            </div>
            {status && <p className="sexta-config-status" role="status">{status}</p>}
            <p className="sexta-config-aviso">A ficha fica guardada na mesa, como as fichas do jogo.</p>
        </div>
    );
}

// 📝 Mecânicas pedidas (core/mecanicasPedidas.js): o que a Sexta-Feira achou nas fichas e o app ainda não sabe fazer.
// Cada pedido tem um prompt pronto para colar no Claude Code; "Copiar prompt de tudo" junta todos num só.
async function copiarTexto(textoCopiar) {
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(textoCopiar); return true; }
    } catch (e) { /* cai no modo antigo abaixo */ }
    try {
        const campo = document.createElement('textarea');
        campo.value = textoCopiar;
        campo.setAttribute('readonly', '');
        campo.className = 'sexta-copiar-oculto';
        document.body.appendChild(campo);
        campo.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(campo);
        return ok;
    } catch (e) { return false; }
}

function MecanicasPedidasConfig() {
    const ctx = useAIForm();
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const [pedidos, setPedidos] = useState(null);
    const [status, setStatus] = useState('');
    const carregar = ctx && ctx.carregarMecanicas;
    const recarregar = useCallback(async () => {
        if (typeof carregar !== 'function') return;
        setPedidos(await carregar());
    }, [carregar]);
    useEffect(() => {
        let vivo = true;
        if (typeof carregar === 'function') carregar().then((l) => { if (vivo) setPedidos(l); }).catch(() => { if (vivo) setPedidos([]); });
        return () => { vivo = false; };
    }, [carregar]);
    const copiar = useCallback(async (textoCopiar, rotulo) => {
        setStatus((await copiarTexto(textoCopiar)) ? `📋 ${rotulo} copiado: cole no Claude Code.` : '❌ Não consegui copiar (o navegador bloqueou).');
    }, []);
    const apagar = useCallback(async (pedido) => {
        if (!ctx || typeof ctx.apagarMecanica !== 'function') return;
        if (ctx.dialogos && !(await ctx.dialogos.confirmar({ titulo: '✓ Mecânica feita', mensagem: `Tirar "${pedido.titulo}" da lista de mecânicas pedidas?`, textoConfirmar: 'Tirar da lista' }))) return;
        const ok = await ctx.apagarMecanica(pedido);
        setStatus(ok ? `✅ "${pedido.titulo}" saiu da lista.` : '❌ Não consegui tirar da lista (sem conexão?).');
        if (ok) recarregar();
    }, [ctx, recarregar]);

    if (!ctx || typeof carregar !== 'function') return null;
    const lista = pedidos || [];
    return (
        <div className="sexta-mecanicas">
            <h4 className="sexta-config-titulo">📝 Mecânicas pedidas ({lista.length})</h4>
            <p className="sexta-config-texto">
                O que a Sexta-Feira achou nas fichas e o app ainda não sabe fazer. Cada pedido tem um prompt pronto para colar no Claude Code;
                depois de implementar, tire da lista.
            </p>
            {pedidos === null ? (
                <p className="sexta-config-texto">Carregando…</p>
            ) : lista.length === 0 ? (
                <div className="sexta-mecanicas-acoes">
                    <p className="sexta-config-texto">Nenhuma mecânica pedida ainda.</p>
                    <button type="button" className="sexta-chip-btn" onClick={recarregar}>🔄 Atualizar</button>
                </div>
            ) : (
                <>
                    <div className="sexta-mecanicas-acoes">
                        <button type="button" className="sexta-chip-btn verde" onClick={() => copiar(montarPromptTodas(lista), `Prompt de ${lista.length} mecânica${lista.length === 1 ? '' : 's'}`)}>📋 Copiar prompt de tudo</button>
                        <button type="button" className="sexta-chip-btn" onClick={recarregar}>🔄 Atualizar</button>
                    </div>
                    <ul className="sexta-mecanicas-lista">
                        {lista.map(p => (
                            <li key={p.id} className="sexta-mecanica">
                                <details>
                                    <summary><strong>{p.titulo}</strong>{p.tecnica ? <span className="sexta-mecanica-origem"> · {p.tecnica}</span> : null}</summary>
                                    <p className="sexta-mecanica-texto">{p.comoFunciona}</p>
                                    {p.trecho && <blockquote className="sexta-mecanica-trecho">{p.trecho}</blockquote>}
                                    {p.autor && <p className="sexta-mecanica-autor">Pedido na conversa de {p.autor}.</p>}
                                </details>
                                <div className="sexta-mecanica-botoes">
                                    <button type="button" className="sexta-chip-btn" onClick={() => copiar(montarPromptMecanica(p), 'Prompt')}>📋 Copiar prompt</button>
                                    {(isMestre || (p.autor && p.autor === meuNome)) && (
                                        <button type="button" className="sexta-chip-btn vermelho" onClick={() => apagar(p)} title="Já foi implementada (ou não precisa)">✓ Feita</button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {status && <p className="sexta-config-status" role="status">{status}</p>}
        </div>
    );
}

// 📌 Memória permanente da mesa: fatos que a Sexta-Feira lembra em toda conversa (gravados pelo
// botão "Memorizar" nas respostas ou quando o Mestre pede no chat). Só o Mestre vê e apaga aqui.
function MemoriaMesaConfig() {
    const ctx = useAIForm();
    if (!ctx) return null;
    const fatos = Object.entries(ctx.sextaFeiraMemoria || {})
        .filter(([, f]) => f && f.texto)
        .sort(([, a], [, b]) => (Number(b.em) || 0) - (Number(a.em) || 0));
    return (
        <div className="sexta-memoria">
            <h4 className="sexta-config-titulo">📌 Memória da mesa ({fatos.length})</h4>
            {fatos.length === 0 ? (
                <p className="sexta-config-texto">Nada memorizado ainda. Use "📌 Memorizar" numa resposta da Sexta-Feira, ou peça no chat: "lembre que...".</p>
            ) : (
                <ul className="sexta-memoria-lista">
                    {fatos.map(([id, f]) => (
                        <li key={id} className="sexta-memoria-item">
                            <span>{f.soMestre ? '🔒 ' : ''}{f.texto}</span>
                            <button type="button" className="sexta-chip-btn vermelho" onClick={async () => { if (await ctx.dialogos.confirmar({ titulo: '🗑️ Esquecer fato', mensagem: `Apagar da memória da Sexta-Feira: "${f.texto}"?`, textoConfirmar: 'Apagar', perigo: true })) ctx.esquecerFato(id); }} title="Esquecer">🗑️</button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
