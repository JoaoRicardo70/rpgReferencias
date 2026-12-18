import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { AdditiveBlending, DoubleSide, Object3D } from 'three';
import useStore from '../../stores/useStore';
import { TIPO_GOLPE_PROJETIL } from '../../core/tipoGolpe';
import { faiscasNaQualidade } from '../../core/qualidade3D';
import {
    COR_CRITICO, COR_FATAL, COR_ERROU, DURACAO_DO_IMPACTO, DURACAO_DO_CORTE,
    efeitoDaEntrada, entradasNovas, juntarEfeitos, duracaoTotal,
    formaDoTrajeto, duracaoDaChegada, peitoDe, destinoDoErro, pontoNoVoo, explosaoDoImpacto,
    faiscasDoImpacto, posicaoDaFaisca, opacidadeAoSumir, sementeDoTexto, escalaDoNivel, faiscasDoNivel,
} from '../../core/efeitosPoder3D';

const PASSO_MAXIMO = 0.1; // segundos: aba parada não pula a animação inteira de uma vez
const PONTOS_DO_RASTRO = 4;
const ATRASO_DO_RASTRO = 0.07; // fração do voo entre um ponto do rastro e o seguinte
const FAISCAS_NO_ACERTO = 6; // o acerto só "encosta"; a explosão de verdade é do dano
const VIDA_DA_ONDA_DE_AREA = 0.9;
const auxiliar = new Object3D();

// ✨ Escuta o feed de combate e devolve os efeitos de poder que estão na tela agora. `ativo` falso (2D, Cego): nada
// aparece, mas a contagem continua andando, para não animar golpes velhos quando o 3D abrir.
export function useEfeitosDePoder3D(ativo) {
    // Só a CONTAGEM do feed: assinar o array redesenharia o mapa (2D também) a cada entrada. As entradas são lidas na hora.
    const total = useStore(s => (Array.isArray(s.feedCombate) ? s.feedCombate.length : 0) + (Number(s.feedDescartados) || 0));
    const antes = useRef(total); // o que já estava no feed ao montar não é animado
    const [efeitos, setEfeitos] = useState([]);
    const timers = useRef(new Set());

    useEffect(() => {
        const anterior = antes.current;
        antes.current = total;
        if (!ativo) return;
        const estado = useStore.getState();
        const novos = entradasNovas(estado.feedCombate, anterior, total).map(e => efeitoDaEntrada(e, { isMestre: !!estado.isMestre })).filter(Boolean);
        if (novos.length === 0) return;
        setEfeitos(lista => juntarEfeitos(lista, novos));
        novos.forEach((ef) => {
            const timer = setTimeout(() => {
                timers.current.delete(timer);
                setEfeitos(lista => lista.filter(x => x.id !== ef.id));
            }, duracaoTotal(ef) * 1000);
            timers.current.add(timer);
        });
    }, [total, ativo]);

    useEffect(() => { if (!ativo) setEfeitos(lista => (lista.length > 0 ? [] : lista)); }, [ativo]);
    useEffect(() => {
        const lista = timers.current;
        return () => { lista.forEach(clearTimeout); lista.clear(); };
    }, []);
    return efeitos;
}

// 💥 Os efeitos de poder dentro da cena 3D. `posicoes` = registro do Tabuleiro3D (onde cada token está desenhado);
// `escondido` = o personagem visto em 1ª pessoa (nele não há explosão nem número: a câmera está nos olhos dele).
// ⚙️ `qualidade`: na Média/Baixa saem menos faíscas (core/qualidade3D.js).
export default function EfeitosPoder3D({ efeitos = [], posicoes, escondido = null, qualidade }) {
    return (efeitos || []).map(ef => <EfeitoDePoder key={ef.id} efeito={ef} posicoes={posicoes} escondido={escondido} qualidade={qualidade} />);
}

const copiar = (p) => (Array.isArray(p) && p.length >= 3 ? [Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0] : null);

// Um golpe: lê onde atacante e alvos estão no momento em que chega (cada um segue seu caminho; o golpe vai até onde
// eles estavam). Alvo que não está na tela (oculto, outra cena) fica de fora; atacante que não está: só o impacto.
const EfeitoDePoder = React.memo(function EfeitoDePoder({ efeito, posicoes, escondido, qualidade }) {
    const golpes = useMemo(() => {
        const mapa = posicoes?.current;
        const ler = (nome) => (mapa?.get ? copiar(mapa.get(nome)) : null);
        const pesDoAtacante = ler(efeito.atacante);
        const de = peitoDe(pesDoAtacante);
        return efeito.alvos.map((alvo) => {
            const pes = ler(alvo.nome);
            if (!pes) return null;
            const peito = peitoDe(pes);
            const forma = formaDoTrajeto(efeito.forma, de, peito);
            const chegada = duracaoDaChegada(forma, de, peito);
            const semente = sementeDoTexto(`${efeito.id}|${alvo.nome}`);
            return {
                ...alvo, pes, peito, de, forma, chegada, semente,
                destino: alvo.acertou ? peito : destinoDoErro(de, peito, alvo.nome),
                faiscas: alvo.acertou ? faiscasDoImpacto(semente, faiscasNaQualidade(efeito.tipo === 'dano' ? faiscasDoNivel(efeito.nivel) : FAISCAS_NO_ACERTO, qualidade)) : [],
            };
        }).filter(Boolean);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    if (golpes.length === 0) return null;
    const acertados = golpes.filter(g => g.acertou);
    return (
        <>
            {golpes.map(g => <GolpeNoAlvo key={g.nome} golpe={g} efeito={efeito} naCamera={!!escondido && g.nome === escondido} />)}
            {efeito.area > 0 && acertados.length > 0 && <OndaDeArea efeito={efeito} golpes={acertados} />}
        </>
    );
});

const corDoImpacto = (efeito) => (efeito.nivel === 'fatal' ? COR_FATAL : efeito.nivel === 'critico' ? COR_CRITICO : efeito.cor);

function GolpeNoAlvo({ golpe, efeito, naCamera }) {
    const relogio = useRef(0);
    const bola = useRef(null);
    const rastro = useRef([]);
    const corte = useRef(null);
    const flash = useRef(null);
    const anel = useRef(null);
    const pedacos = useRef(null);
    const escala = efeito.tipo === 'dano' ? escalaDoNivel(efeito.nivel) : 0.7;
    const ehProjetil = golpe.forma === TIPO_GOLPE_PROJETIL && !!golpe.de;
    const ehCorte = !ehProjetil && !!golpe.de;
    const corImpacto = corDoImpacto(efeito);
    const comImpacto = golpe.acertou;
    const mostrarExplosao = comImpacto && !naCamera;
    // O corte fica de frente para quem bateu (perpendicular à linha atacante → alvo).
    const anguloDoCorte = golpe.de ? Math.atan2(golpe.peito[0] - golpe.de[0], golpe.peito[2] - golpe.de[2]) : 0;

    function desenharPedacos(t) {
        const malha = pedacos.current;
        if (!malha?.setMatrixAt) return;
        for (let i = 0; i < golpe.faiscas.length; i++) {
            const f = golpe.faiscas[i];
            const p = posicaoDaFaisca(f, t, escala);
            auxiliar.position.set(golpe.peito[0] + p[0], golpe.peito[1] + p[1], golpe.peito[2] + p[2]);
            auxiliar.rotation.set(t * 9 + i, t * 7, 0);
            auxiliar.scale.setScalar(f.tamanho * escala * (1 - Math.min(1, t / DURACAO_DO_IMPACTO)));
            auxiliar.updateMatrix();
            malha.setMatrixAt(i, auxiliar.matrix);
        }
        malha.instanceMatrix.needsUpdate = true;
    }
    // Antes do primeiro quadro as faíscas estão no peito, mas escondidas (aparecem só no impacto).
    useLayoutEffect(() => { if (pedacos.current) { desenharPedacos(0); pedacos.current.visible = false; } }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        relogio.current += Math.min(delta, PASSO_MAXIMO);
        const t = relogio.current;
        const k = golpe.chegada > 0 ? t / golpe.chegada : 1;
        // 🔮 Projétil: vai do peito do atacante até o alvo (ou passa raspando, se errou), com um rastro atrás.
        if (ehProjetil) {
            const voando = k < (golpe.acertou ? 1 : 1.15);
            if (bola.current) {
                bola.current.visible = voando;
                if (voando) {
                    const p = pontoNoVoo(golpe.de, golpe.destino, Math.min(1, k));
                    bola.current.position.set(p[0], p[1], p[2]);
                }
            }
            rastro.current.forEach((m, i) => {
                if (!m) return;
                const ki = k - (i + 1) * ATRASO_DO_RASTRO;
                m.visible = voando && ki > 0;
                if (m.visible) {
                    const p = pontoNoVoo(golpe.de, golpe.destino, Math.min(1, ki));
                    m.position.set(p[0], p[1], p[2]);
                }
            });
        }
        // ⚔️ Corte: um arco que varre na frente do alvo enquanto o golpe chega.
        if (ehCorte && corte.current) {
            const kc = t / DURACAO_DO_CORTE;
            const vivo = kc >= 0 && kc <= 1.6;
            corte.current.visible = vivo;
            if (vivo) {
                corte.current.rotation.set(0, anguloDoCorte, (golpe.acertou ? -1.2 : -0.6) + kc * 2.2);
                corte.current.material.opacity = Math.max(0, kc <= 1 ? 0.95 : 0.95 * (1.6 - kc) / 0.6);
            }
        }
        // 💥 Impacto: clarão no peito, anel no chão e faíscas, depois que o golpe chega.
        const ti = t - golpe.chegada;
        if (flash.current) {
            const o = explosaoDoImpacto(ti * 1.4, efeito.nivel);
            flash.current.visible = mostrarExplosao && o.visivel;
            flash.current.scale.setScalar(o.raio * (efeito.tipo === 'dano' ? 0.75 : 0.45));
            flash.current.material.opacity = o.opacidade * 0.85;
        }
        if (anel.current) {
            const o = explosaoDoImpacto(ti, efeito.nivel);
            anel.current.visible = comImpacto && o.visivel;
            anel.current.scale.setScalar(o.raio * (efeito.tipo === 'dano' ? 1.1 : 0.6));
            anel.current.material.opacity = o.opacidade * 0.9;
        }
        if (pedacos.current) {
            const ativo = mostrarExplosao && ti >= 0 && ti <= DURACAO_DO_IMPACTO;
            pedacos.current.visible = ativo;
            if (ativo) {
                desenharPedacos(ti);
                pedacos.current.material.opacity = opacidadeAoSumir(ti, DURACAO_DO_IMPACTO);
            }
        }
    });

    const material = (cor, opacidade = 1) => (
        <meshBasicMaterial color={cor} transparent opacity={opacidade} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
    );
    const textoNoAlvo = !naCamera && (golpe.acertou ? efeito.numero : 'Errou');
    const rotuloDoNivel = efeito.nivel === 'fatal' ? 'FATAL!' : efeito.nivel === 'critico' ? 'CRÍTICO!' : '';
    const classe = golpe.acertou ? `efeito3d-numero efeito3d-numero--${efeito.nivel}` : 'efeito3d-numero efeito3d-numero--errou';

    return (
        <>
            {ehProjetil && (
                <>
                    <group ref={bola} visible={false}>
                        <mesh scale={0.1 * escala}>
                            <sphereGeometry args={[1, 12, 10]} />
                            {material('#ffffff')}
                        </mesh>
                        <mesh scale={0.22 * escala}>
                            <sphereGeometry args={[1, 14, 12]} />
                            {material(efeito.cor, 0.7)}
                        </mesh>
                    </group>
                    {Array.from({ length: PONTOS_DO_RASTRO }, (_, i) => (
                        <mesh key={i} ref={(m) => { rastro.current[i] = m; }} visible={false} scale={0.16 * escala * (1 - (i + 1) / (PONTOS_DO_RASTRO + 1))}>
                            <sphereGeometry args={[1, 10, 8]} />
                            {material(efeito.cor, 0.45 * (1 - i / PONTOS_DO_RASTRO))}
                        </mesh>
                    ))}
                </>
            )}
            {ehCorte && !naCamera && (
                <mesh ref={corte} position={golpe.peito} visible={false} scale={escala}>
                    <ringGeometry args={[0.42, 0.56, 28, 1, 0, Math.PI * 0.85]} />
                    <meshBasicMaterial color={efeito.cor} transparent opacity={0.95} blending={AdditiveBlending} depthWrite={false} toneMapped={false} side={DoubleSide} />
                </mesh>
            )}
            {comImpacto && (
                <>
                    <mesh ref={flash} position={golpe.peito} visible={false}>
                        <sphereGeometry args={[1, 16, 12]} />
                        {material(corImpacto, 0.85)}
                    </mesh>
                    <mesh ref={anel} position={[golpe.pes[0], golpe.pes[1] + 0.05, golpe.pes[2]]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
                        <ringGeometry args={[0.8, 1, 40]} />
                        {material(corImpacto, 0.9)}
                    </mesh>
                    {golpe.faiscas.length > 0 && (
                        <instancedMesh ref={pedacos} args={[null, null, golpe.faiscas.length]} frustumCulled={false}>
                            <boxGeometry args={[1, 1, 1]} />
                            {material(efeito.cor)}
                        </instancedMesh>
                    )}
                </>
            )}
            {/* O número (ou "Errou") sobe do alvo quando o golpe chega: animação no CSS, começando no tempo da chegada. */}
            {textoNoAlvo && (
                <Html position={[golpe.pes[0], golpe.pes[1] + 1.5, golpe.pes[2]]} style={{ pointerEvents: 'none' }}>
                    <div className={classe} style={{ '--cor-golpe': golpe.acertou ? corImpacto : COR_ERROU, animationDelay: `${golpe.chegada.toFixed(2)}s` }} aria-hidden="true">
                        {golpe.acertou && rotuloDoNivel && <small className="efeito3d-numero-nivel">{rotuloDoNivel}</small>}
                        <span>{textoNoAlvo}{golpe.acertou && efeito.morreu ? ' 💀' : ''}</span>
                    </div>
                </Html>
            )}
        </>
    );
}

// 🌊 Dano em área: uma onda no chão, do centro dos atingidos até o tamanho da área (em casas).
function OndaDeArea({ efeito, golpes }) {
    const onda = useRef(null);
    const relogio = useRef(0);
    const inicio = Math.max(...golpes.map(g => g.chegada));
    const centro = useMemo(() => {
        const n = golpes.length;
        return [golpes.reduce((s, g) => s + g.pes[0], 0) / n, Math.min(...golpes.map(g => g.pes[1])) + 0.04, golpes.reduce((s, g) => s + g.pes[2], 0) / n];
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    useFrame((_, delta) => {
        relogio.current += Math.min(delta, PASSO_MAXIMO);
        const t = relogio.current - inicio;
        if (!onda.current) return;
        const vivo = t >= 0 && t <= VIDA_DA_ONDA_DE_AREA;
        onda.current.visible = vivo;
        if (!vivo) return;
        const k = t / VIDA_DA_ONDA_DE_AREA;
        onda.current.scale.setScalar(Math.max(0.01, (efeito.area + 0.5) * (1 - Math.pow(1 - k, 2))));
        onda.current.material.opacity = 0.75 * (1 - k);
    });
    return (
        <mesh ref={onda} position={centro} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
            <ringGeometry args={[0.9, 1, 56]} />
            <meshBasicMaterial color={corDoImpacto(efeito)} transparent opacity={0.75} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
    );
}
