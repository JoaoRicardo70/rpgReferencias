// 🤖 Sexta-Feira: cabeçalhos. O chat, os registros e a configuração moram em AIChat.jsx, AIRegistros.jsx e AIConfig.jsx
// (reexportados aqui, para quem já importava deste arquivo).
import { useAIForm } from './AIFormContext';
import { FALLBACK } from './fallbackIA';

export { AIChat } from './AIChat';
export { AITierList, AILore, ABAS_CODEX, AIAreaCentral } from './AIRegistros';
export { AIConfig } from './AIConfig';
export { AICapituladorHeader } from './AICapituladorHeader';

export function AIHeader() {
    const ctx = useAIForm();
    if (!ctx) return FALLBACK;
    const { subAba, setSubAba, isMestre, iaConfigurada } = ctx;
    const emCodex = ['lore', 'tierlist', 'arvore'].includes(subAba);

    return (
        <div className="sexta-header">
            <h2 className="sexta-header-titulo">
                Sexta-Feira (IA Central)
                <span className={`sexta-status ${iaConfigurada ? 'online' : 'offline'}`}>{iaConfigurada ? '● online' : '● sem chave'}</span>
            </h2>
            {/* 📚 Codex = Registros + Tier List + Árvore (sub-abas dentro dele) */}
            <nav className="sexta-nav" role="tablist" aria-label="Seções da Sexta-Feira">
                {[
                    { id: 'chat', rotulo: '💬 Chat', ativo: subAba === 'chat', ir: () => setSubAba('chat') },
                    { id: 'codex', rotulo: '📚 Codex', ativo: emCodex, ir: () => { if (!emCodex) setSubAba('lore'); } },
                    { id: 'gravador', rotulo: '🎙️ Gravador', ativo: subAba === 'gravador', ir: () => setSubAba('gravador') },
                    // Jogadores também: lá fica a 📄 Ficha de referência do próprio personagem.
                    { id: 'config', rotulo: '⚙️ Config', ativo: subAba === 'config', ir: () => setSubAba('config') },
                ].map(item => (
                    <button key={item.id} type="button" role="tab" aria-selected={item.ativo} className={`sexta-nav-item${item.ativo ? ' ativo' : ''}`} onClick={item.ir}>{item.rotulo}</button>
                ))}
            </nav>
        </div>
    );
}
