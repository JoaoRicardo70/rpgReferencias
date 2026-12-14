import React, { useMemo } from 'react';
import useStore from '../../stores/useStore';
import { esteticaDoRetrato, recorteDaFotoPelaMoldura, urlParaMascara } from '../../core/avatar';
import { classeDaFicha } from '../../core/classesFicha';
import { mesclarOverridesCompendio } from '../../core/compendioOverrides';
import { useImagemQueCarrega } from '../../hooks/useImagemQueCarrega';
import useMolduraTemJanela from '../../hooks/useMolduraTemJanela';

// O retrato da ficha como na Ficha Definitiva (Marcados.jsx): a foto (recortada pela janela da moldura quando a moldura
// é PNG transparente), a moldura tingida com a cor escolhida (multiply/color/overlay) e o ícone da classe embaixo, tingido
// junto. `escala` = largura do retrato ÷ 320 (o tamanho do retrato da Ficha Definitiva), para o ícone ficar proporcional.
// Valores vindos da ficha (urls, cores, opacidades) são os únicos estilos em linha.

// As três camadas de tinta da Ficha Definitiva. `mascara` = url da imagem que recorta a tinta (só no modo normal).
function Tintas({ cor, opMultiply, opColor, opOverlay, mascara, tamanhoMascara = '100% 100%' }) {
    if (!cor || cor.toLowerCase() === '#ffffff') return null;
    const recorte = mascara ? {
        WebkitMaskImage: urlParaMascara(mascara), maskImage: urlParaMascara(mascara),
        WebkitMaskSize: tamanhoMascara, maskSize: tamanhoMascara,
        WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center', maskPosition: 'center',
    } : {};
    return (
        <>
            <span className="retrato-moldura-tinta" style={{ backgroundColor: cor, mixBlendMode: 'multiply', opacity: opMultiply, ...recorte }} />
            <span className="retrato-moldura-tinta" style={{ backgroundColor: cor, mixBlendMode: 'color', opacity: opColor, ...recorte }} />
            <span className="retrato-moldura-tinta" style={{ backgroundColor: cor, mixBlendMode: 'overlay', opacity: opOverlay, ...recorte }} />
        </>
    );
}

export default function RetratoComMoldura({ ficha, img, letra = '?', escala = 0.35, className = '' }) {
    const personagens = useStore(s => s.personagens);
    const est = esteticaDoRetrato(ficha);
    const classesGlobais = useMemo(() => mesclarOverridesCompendio(personagens, ficha).classes, [personagens, ficha]);
    const classe = classeDaFicha(ficha, classesGlobais);
    const iconeFinal = useImagemQueCarrega([est.iconeClasse, classe && classe.iconeUrl].filter(u => typeof u === 'string' && u.trim() !== ''));
    const temJanela = useMolduraTemJanela(est.modo === 'normal' ? est.moldura : '');
    const recorte = img ? recorteDaFotoPelaMoldura(est.moldura, est.modo, est.fotoNaMoldura && temJanela !== false) : {};
    const tinta = { cor: est.cor, opMultiply: est.opMultiply, opColor: est.opColor, opOverlay: est.opOverlay };
    const tamIcone = Math.max(14, Math.round(est.iconeTamanho * escala));
    const mostraClasse = !!(classe || est.iconeClasse);

    return (
        <div className={`retrato-moldura ${className}`}>
            {img
                ? <img className="retrato-moldura-foto" src={img} alt="" style={recorte} />
                : <span className="retrato-moldura-letra" aria-hidden="true">{letra}</span>}
            {est.moldura && (
                <div className="retrato-moldura-arte" style={{ mixBlendMode: est.modo }}>
                    <img src={est.moldura} alt="" />
                    <Tintas {...tinta} mascara={est.modo === 'normal' ? est.moldura : null} />
                </div>
            )}
            {mostraClasse && (
                <div className="retrato-moldura-classe" title={classe && classe.nome ? `Classe: ${classe.nome}` : 'Classe'}
                    style={{ bottom: `${Math.round(est.iconeOffsetY * escala)}px`, width: `${tamIcone}px`, height: `${tamIcone}px` }}>
                    {iconeFinal ? (
                        <span className="retrato-moldura-classe-img">
                            <img src={iconeFinal} alt="" />
                            <Tintas {...tinta} mascara={iconeFinal} tamanhoMascara="contain" />
                        </span>
                    ) : (
                        <span className="retrato-moldura-classe-losango" style={{ background: (classe && classe.cor) || undefined, borderWidth: `${Math.max(1, Math.round(tamIcone / 35))}px` }}>
                            <span style={{ fontSize: `${Math.max(8, Math.round(tamIcone * 0.4))}px` }}>{(classe && classe.icone) || '👤'}</span>
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
