// ⚙️ Sexta-Feira: configuração (chave e modelo do Gemini, voz da Microsoft, memória da mesa). Saiu de AISubComponents.jsx (que reexporta).
import { useCallback, useEffect, useState } from 'react';
import { useAIForm } from './AIFormContext';
import { MODELO_GEMINI_PADRAO } from '../../core/sextaFeira';
import { falar, testarVozAzure } from '../../services/falaSexta';
import { normalizarRegiaoAzure } from '../../core/vozAzure';
import { lerConfig } from '../../core/configuracoes';
import { listarModelosGemini } from '../../services/sextaFeiraIA';
import { FALLBACK } from './fallbackIA';

export function AIConfig() {
    const ctx = useAIForm();
    const configAtual = ctx?.sextaFeiraConfig;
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
    if (!ctx.isMestre) return <div className="def-box sexta-config"><p>Somente o Mestre configura a Sexta-Feira.</p></div>;

    const salvar = async (novaChave) => {
        setStatus('Salvando...');
        try {
            await ctx.salvarConfigSextaFeira({ chaveGemini: novaChave, modelo });
            setStatus(novaChave.trim() ? '✅ Configuração salva. A Sexta-Feira já está disponível para a mesa.' : '🗑️ Chave removida. A Sexta-Feira ficou offline.');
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
                <li>Cole a chave abaixo, clique em <strong>Testar chave</strong>, escolha o modelo e salve. Todos da mesa passam a usar a Sexta-Feira.</li>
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
                    <button type="button" className="btn-neon btn-red" onClick={async () => { if (await ctx.dialogos.confirmar({ titulo: '🗑️ Remover chave', mensagem: 'Remover a chave? A Sexta-Feira ficará offline para toda a mesa.', textoConfirmar: 'Remover', perigo: true })) { setChave(''); salvar(''); } }}>🗑️ Remover chave</button>
                )}
            </div>
            {status && <p className="sexta-config-status">{status}</p>}
            <VozAzureConfig />
            <MemoriaMesaConfig />
            <p className="sexta-config-aviso">⚠️ Qualquer pessoa desta mesa consegue ler a chave (o navegador dela precisa usá-la). Use uma chave só para isto. Se desconfiar de abuso, apague a chave no AI Studio, crie outra e salve aqui: vale para a mesa toda na hora.</p>
        </div>
    );
}

// 🎙️ Voz natural da Microsoft (Azure Speech, plano gratuito F0): as vozes "Natural" do Edge em qualquer navegador e no
// app desktop. Chave + região gravadas na config da mesa; cada jogador escolhe a voz nas Configurações.
function VozAzureConfig() {
    const ctx = useAIForm();
    const configAtual = ctx?.sextaFeiraConfig;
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
            setStatus(novaChave.trim() ? '✅ Voz natural salva para a mesa toda.' : '🗑️ Voz natural removida.');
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
