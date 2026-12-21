// 📖 Sexta-Feira: cabeçalho do Capitulador (Registros). Arquivo próprio para AIRegistros.jsx usar sem import circular com AISubComponents.jsx.
import { useAIForm } from './AIFormContext';
import { FALLBACK } from './fallbackIA';

export function AICapituladorHeader() {
    const ctx = useAIForm();
    if (!ctx) return FALLBACK;
    const { 
        subAba, loreFoco, setLoreFoco, 
        capituloAtivoId, setCapituloAtivoId, capFuturoAtivoId, setCapFuturoAtivoId, 
        arcoAtivoIdPresente, setArcoAtivoIdPresente, arcoAtivoIdFuturo, setArcoAtivoIdFuturo,
        capitulosPresente, capitulosFuturo, capituloAtivoObj,
        editarTituloCapitulo, apagarCapitulo, adicionarCapitulo,
        adicionarArco, editarTituloArco, apagarArco,
        podeEditarRegistros, podeVerFuturo, registrosCompartilhados
    } = ctx;

    return (
        <div style={{ marginBottom: '15px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                <div>
                    <h3 style={{ color: loreFoco === 'presente' ? '#00ffcc' : '#ffcc00', marginTop: 0, margin: 0, transition: 'color 0.3s' }}>
                        {subAba === 'lore' ? '📜 Registros Akáshicos' : '📊 Níveis de Ameaça (Tier List Interativa)'}
                    </h3>
                    <p style={{ color: '#aaa', fontSize: '0.9em', margin: 0 }}>
                        {loreFoco === 'presente' ? 'Visualizando: Linha do Tempo Atual' : 'Visualizando: Ecos do Futuro'}
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button className={`btn-neon ${loreFoco === 'presente' ? 'btn-green' : ''}`} onClick={() => setLoreFoco('presente')} style={{ padding: '8px 15px', fontSize: '0.9em', margin: 0, opacity: loreFoco === 'presente' ? 1 : 0.5 }}>⏳ Presente</button>
                    {podeVerFuturo && (
                        <button className={`btn-neon ${loreFoco === 'futuro' ? 'btn-gold' : ''}`} onClick={() => setLoreFoco('futuro')} style={{ padding: '8px 15px', fontSize: '0.9em', margin: 0, opacity: loreFoco === 'futuro' ? 1 : 0.5 }}>🚀 Futuro</button>
                    )}
                </div>
            </div>
            {registrosCompartilhados && (
                <p className="sexta-registros-aviso">
                    {podeEditarRegistros ? '🌐 Registros da mesa: o que você edita aqui aparece para todos os jogadores.' : '🔒 Registros da mesa: somente o Mestre edita.'}
                </p>
            )}

            {/* LINHA 1: GESTÃO DE CAPÍTULOS */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', paddingBottom: '10px', borderBottom: '1px solid #333', flexWrap: 'wrap' }}>
                <span style={{ color: loreFoco === 'presente' ? '#00ffcc' : '#ffcc00', fontWeight: 'bold' }}>📖 Capítulo:</span>
                <select className="input-neon" value={loreFoco === 'presente' ? capituloAtivoId : capFuturoAtivoId} onChange={(e) => loreFoco === 'presente' ? setCapituloAtivoId(Number(e.target.value)) : setCapFuturoAtivoId(Number(e.target.value))} style={{ flex: 1, minWidth: '150px', borderColor: loreFoco === 'presente' ? '#00ffcc' : '#ffcc00', color: '#fff', padding: '8px', backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    {(loreFoco === 'presente' ? capitulosPresente : capitulosFuturo).map(cap => <option key={cap.id} value={cap.id} style={{ color: '#000' }}>{cap.titulo}</option>)}
                </select>
                {podeEditarRegistros && (
                    <div style={{ display: 'flex', gap: '5px' }}>
                        <button className="btn-neon btn-gold" onClick={editarTituloCapitulo} style={{ padding: '8px 15px', margin: 0 }} title="Editar Nome do Capítulo">✏️</button>
                        <button className="btn-neon btn-red" onClick={apagarCapitulo} style={{ padding: '8px 15px', margin: 0 }} title="Apagar Capítulo Inteiro">🗑️</button>
                        <button className="btn-neon btn-green" onClick={adicionarCapitulo} style={{ padding: '8px 15px', margin: 0 }}>➕ Novo Capítulo</button>
                    </div>
                )}
            </div>

            {/* LINHA 2: GESTÃO DE ARCOS DENTRO DO CAPÍTULO ATUAL */}
            {subAba === 'lore' && (
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', paddingTop: '10px', paddingBottom: '10px', borderBottom: '1px solid #333', flexWrap: 'wrap' }}>
                    <span style={{ color: '#0088ff', fontWeight: 'bold' }}>📂 Arco:</span>
                    <select className="input-neon" value={loreFoco === 'presente' ? arcoAtivoIdPresente : arcoAtivoIdFuturo} onChange={(e) => loreFoco === 'presente' ? setArcoAtivoIdPresente(Number(e.target.value)) : setArcoAtivoIdFuturo(Number(e.target.value))} style={{ flex: 1, minWidth: '150px', borderColor: '#0088ff', color: '#fff', padding: '8px', backgroundColor: 'rgba(0,0,0,0.5)' }}>
                        {capituloAtivoObj?.arcos?.map(a => <option key={a.id} value={a.id} style={{ color: '#000' }}>{a.titulo}</option>)}
                    </select>
                    {podeEditarRegistros && (
                        <div style={{ display: 'flex', gap: '5px' }}>
                            <button className="btn-neon btn-gold" onClick={editarTituloArco} style={{ padding: '8px 15px', margin: 0 }} title="Editar Nome do Arco">✏️</button>
                            <button className="btn-neon btn-red" onClick={apagarArco} style={{ padding: '8px 15px', margin: 0 }} title="Apagar este Arco">🗑️</button>
                            <button className="btn-neon btn-blue" onClick={adicionarArco} style={{ padding: '8px 15px', margin: 0 }}>➕ Novo Arco Aqui</button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// Ações embaixo de cada resposta da Sexta-Feira: mandar pros Registros (com o destino sugerido
// pelo resumo de sessão já escolhido) e, pro Mestre, gravar na memória permanente da mesa.
