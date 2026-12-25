import React, { useState, useCallback } from 'react';
import { lerGrimorio, salvarGrimorio, aplicarVariaveisGrimorio, calcularCoresCarta } from '../../core/aparenciaGrimorio';
import { PaletasDoGrimorio } from '../perfil/GrimorioPersonalizar';
import { EditorCoresCarta, EditorCoresBarras } from './CartaRecolorida';

const CHAVE_ABERTO = 'rpg_grimorio_aparencia_aberta';

function lerAberto() {
    try { return typeof localStorage !== 'undefined' && localStorage.getItem(CHAVE_ABERTO) === '1'; } catch (e) { return false; }
}
function salvarAberto(aberto) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(CHAVE_ABERTO, aberto ? '1' : '0'); } catch (e) { /* sem espaço */ }
}

// 📖 Painel "Aparência" da Ficha, embaixo do Sumário: junta num lugar só as cores do livro (energia e página, só deste
// aparelho e só no estilo Grimório: `comPaletas`), as cores da carta e as das barras (salvas na ficha: a mesa toda vê).
// Começa recolhido, com as cores atuais à mostra; lembra se o jogador deixou aberto.
export default function AparenciaFicha({ carta, coresBarras, onCarta, onBarras, ehCarta, onUsarCarta, comPaletas = true }) {
    const [aberto, setAberto] = useState(lerAberto);
    const [escolha, setEscolha] = useState(lerGrimorio);
    const coresCarta = calcularCoresCarta(carta);

    const alternar = useCallback(() => {
        setAberto(a => { salvarAberto(!a); return !a; });
    }, []);

    const mudarTema = useCallback((campo, cor) => {
        const nova = salvarGrimorio({ ...escolha, [campo]: cor });
        setEscolha(nova);
        aplicarVariaveisGrimorio(nova);
    }, [escolha]);

    return (
        <section className={`grim-aparencia${aberto ? ' aberta' : ''}`} aria-label="Aparência">
            <button type="button" className="grim-aparencia-cabeca" aria-expanded={aberto} onClick={alternar}>
                <span className="grim-aparencia-titulo">Aparência</span>
                <span className="grim-aparencia-amostras" aria-hidden="true">
                    {comPaletas && <span className="grim-amostra-redonda" style={{ background: escolha.energia }} />}
                    {comPaletas && <span className="grim-amostra-quadrada" style={{ background: escolha.pagina }} />}
                    <span className="grim-amostra-redonda" style={{ background: coresCarta.metalMeio }} />
                    <span className="grim-amostra-estrela" style={{ color: coresCarta.corEstrela }}>★</span>
                </span>
                <span className={`grim-personalizar-seta${aberto ? ' aberta' : ''}`} aria-hidden="true">▾</span>
            </button>
            {aberto && (
                <div className="grim-aparencia-corpo">
                    {comPaletas && <PaletasDoGrimorio escolha={escolha} onMudar={mudarTema} />}
                    {ehCarta ? (
                        <EditorCoresCarta carta={carta} onChange={onCarta} />
                    ) : (
                        <div className="carta-editor">
                            <div className="carta-editor-titulo">🃏 Cores da carta</div>
                            <p className="grim-nota">As cores de moldura, metal e estrelas valem para a moldura Carta (prata). O botão troca a moldura atual da ficha por ela.</p>
                            <button type="button" className="carta-editor-restaurar" onClick={onUsarCarta}>Usar a moldura Carta</button>
                        </div>
                    )}
                    <EditorCoresBarras coresBarras={coresBarras} onChange={onBarras} />
                </div>
            )}
        </section>
    );
}
