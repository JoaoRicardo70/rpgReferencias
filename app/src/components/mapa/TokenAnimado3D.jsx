import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { descreverEstadosDoStandee } from '../../core/estadosNoStandee';
import { AdditiveBlending, CatmullRomCurve3, DoubleSide, TubeGeometry, Vector3 } from 'three';
import { montarTrajeto, posicaoNoTrajeto, pulinhoNoTrajeto, progressoNoTrajeto, flutuacao, faseDoNome, ritmoDoEncadeamento, inclinacaoDoVoo, trajetoDoPassoDoTeclado, CAMINHO_CURTO_PARA_ENCADEAR } from '../../core/movimento3D';
import { trajetoDoArremesso } from '../../core/arremesso3D';
import { foiArraste } from '../../core/camera3D';
import {
    LARGURA_PLACA, ALTURA_PLACA, ALTURA_BASE, RAIO_BASE, COR_SEM_TINGIR,
    letraDoToken, imagemDoToken, anguloParaCamera, alturaDoRotulo,
} from '../../core/standee3D';
import { useTexturasDoStandee } from './texturaStandee';

const PASSO_MAXIMO = 0.1; // segundos: se a aba ficou parada, a animação não dá um salto gigante ao voltar
const COR_SOMBRA = '#000000';
const SEGMENTOS_DO_RASTRO = 64;
const LADOS_DO_RASTRO = 6;
const SUMIR_RASTRO = 0.8; // segundos para o rastro do arremesso sumir depois que ele para
const INCLINACAO_NO_ARREMESSO = 1.1; // radianos: a placa tomba no meio do voo e se endireita ao parar
const RAPIDEZ_DA_INCLINACAO = 6; // quão rápido a inclinação do voo acompanha a curva
const ALTURA_PARA_PLANAR = 0.3; // casas: acima disso ele está no ar (inclina nas curvas)
const COR_DA_MIRA = '#ff003c';
const PULSO_DA_MIRA = 5; // radianos por segundo: o anel do alvo pulsa devagar
const PRAZO_DA_PREVISAO = 4; // segundos: passo previsto que as regras não confirmaram (recusado) volta para onde elas dizem
const LEMBRAR_PREVISAO_POR = 8; // segundos: até quando o eco atrasado de um passo previsto (conexão lenta) é reconhecido
const PREVISOES_LEMBRADAS = 24;
const chaveDoDesenho = (x, y, alt) => `${x},${y},${alt}`;

// 🏃🪧 Um personagem no 3D: um standee (placa em pé com a imagem da ficha, sobre uma base na cor do jogador) que vira
// de frente para a câmera. Sem imagem, ou se ela não carregar, a placa mostra a inicial; vulto é uma placa cinza com "?".
// A posição das regras (casa e altitude) chega pelas props; quando ela muda, o token não
// teletransporta: anda até lá contornando obstáculos, ou voa num arco por cima deles (core/movimento3D.js). Parado no ar,
// flutua de leve, com uma sombra no chão e uma linha mostrando a altura.
// 💥 `arremesso` (o efeito do arremesso deste token, ou null): em vez de andar, sai voando em linha reta até onde parou,
// tombando e deixando um rastro (core/arremesso3D.js). `registro` (ref com um Map): onde ele está desenhado a cada quadro,
// para a câmera seguir. `escondido`: em primeira pessoa o próprio standee some (a câmera está nos olhos dele).
// 🩸 `tk.estados`: { itens, resto } de core/estadosNoStandee.js (as condições ativas, em cima do nome).
// 🎯 `mirado`: é o alvo dos meus ataques — um anel vermelho pulsando no pé e o nome com a mira.
// ⌨️🔮 `previsao` (ref, só no personagem que eu movo): o passo que o teclado acabou de mandar. Ele já sai andando no mesmo
// quadro, em trechos retos e velocidade constante (core/movimento3D.js, trajetoDoPassoDoTeclado), sem esperar a posição
// das regras; quando ela chega igual (o eco), nada muda. Se não chegar (passo recusado), em PRAZO_DA_PREVISAO ele volta.
export default function TokenAnimado3D({ tk, altitude, alturas, mapSize, aoClicar, arremesso = null, registro = null, escondido = false, mirado = false, previsao = null }) {
    const temEstados = !!(tk.estados && Array.isArray(tk.estados.itens) && (tk.estados.itens.length > 0 || tk.estados.resto > 0));
    const grupo = useRef(null);
    const placa = useRef(null);
    const sombra = useRef(null);
    const linha = useRef(null);
    const anelDaMira = useRef(null);
    const atual = useRef([tk.x + 0.5, altitude, tk.y + 0.5]); // onde está desenhado agora: [x, altura, z] em casas
    const trajeto = useRef(null);
    const inicio = useRef(0);
    const relogio = useRef(0);
    const paradoDesde = useRef(0);
    const fase = faseDoNome(tk.nome);
    const texturas = useTexturasDoStandee(imagemDoToken(tk), tk.cor, letraDoToken(tk));
    const relevo = useRef({ alturas, mapSize });
    relevo.current = { alturas, mapSize };
    const efeito = useRef(arremesso);
    efeito.current = arremesso;
    const idArremesso = arremesso?.id || '';
    const ultimaPosicao = useRef('');
    const [rastro, setRastro] = useState(null); // geometria do rastro do arremesso (some sozinho)
    const malhaRastro = useRef(null);
    const fimDoRastro = useRef(null);
    const fimDoUltimoTrajeto = useRef(-Infinity); // quando o último trajeto terminou andando (para emendar o próximo)
    const ultimoEraCurto = useRef(false); // só um passo curto (teclado) emenda: um clique longo antes não dita o ritmo
    const anterior = useRef(null); // posição desenhada no quadro anterior (velocidade para inclinar no voo)
    const inclinacao = useRef(0);
    const seqVisto = useRef(previsao?.current?.seq || 0); // último passo previsto já desenhado
    const previstas = useRef([]); // [{ chave, quando }] passos previstos cujo eco nas regras ainda pode chegar
    const aguardando = useRef(false); // o último passo previsto ainda não foi confirmado pelas regras
    const ultimaPrevisaoEm = useRef(-Infinity);
    const regras = useRef(null); // a posição das regras agora (para voltar se a previsão não se confirmar)
    regras.current = { x: tk.x, y: tk.y, alt: altitude };

    // Mudou a posição nas regras: monta o caminho a partir de onde ele está desenhado (mesmo no meio de outro caminho).
    // Se é um arremesso, o caminho é o voo reto; o efeito pode chegar antes ou depois da posição (cada um vem por um lado).
    useEffect(() => {
        const chave = chaveDoDesenho(tk.x, tk.y, altitude);
        const mesmaPosicao = chave === ultimaPosicao.current;
        ultimaPosicao.current = chave;
        // O eco de um passo do teclado que já está sendo (ou vai ser, neste quadro) desenhado: nada a refazer.
        if (!idArremesso) {
            const pendente = previsao?.current;
            if (pendente && pendente.seq !== seqVisto.current && pendente.nome === tk.nome && chaveDoDesenho(pendente.x, pendente.y, pendente.alt) === chave) return;
            const i = previstas.current.findIndex(p => p.chave === chave);
            if (i >= 0) {
                if (i === previstas.current.length - 1) aguardando.current = false;
                previstas.current = previstas.current.slice(i + 1); // os anteriores a ele não vêm mais
                return;
            }
        }
        if (mesmaPosicao && !idArremesso) return; // só o arremesso terminou: nada a refazer
        const [cx, ca, cz] = atual.current;
        const voo = idArremesso ? trajetoDoArremesso(atual.current, { x: tk.x, y: tk.y, alt: altitude }, efeito.current?.impacto) : null;
        if (mesmaPosicao && idArremesso && !voo) return;
        // Teclado segurado: o passo novo chega com o anterior ainda em curso (ou acabado de terminar) e emenda nele, em
        // velocidade constante no ritmo em que os passos estão chegando.
        const ritmo = voo || !ultimoEraCurto.current ? null : ritmoDoEncadeamento({
            emMovimento: !!trajeto.current && !trajeto.current.arremesso,
            desdeQueParou: relogio.current - fimDoUltimoTrajeto.current,
            desdeOInicioAnterior: relogio.current - inicio.current,
        });
        const novo = voo || montarTrajeto({ x: cx - 0.5, y: cz - 0.5, alt: ca }, { x: tk.x, y: tk.y, alt: altitude }, { ...relevo.current, ritmo });
        if (voo) {
            fimDoRastro.current = null;
            const tubo = new TubeGeometry(new CatmullRomCurve3(voo.pontos.map(p => new Vector3(p[0], p[1] + ALTURA_PLACA / 2, p[2]))), SEGMENTOS_DO_RASTRO, 0.05, LADOS_DO_RASTRO, false);
            tubo.setDrawRange(0, 0); // vai aparecendo junto com o voo (no useFrame)
            setRastro(tubo);
        }
        if (novo) {
            ultimoEraCurto.current = !novo.arremesso && novo.comprimento <= CAMINHO_CURTO_PARA_ENCADEAR;
            trajeto.current = novo;
            inicio.current = relogio.current;
        } else {
            trajeto.current = null;
            atual.current = [tk.x + 0.5, altitude, tk.y + 0.5];
            paradoDesde.current = relogio.current; // apareceu direto: a flutuação recomeça suave, sem tranco
        }
    }, [tk.x, tk.y, altitude, idArremesso]);

    // O rastro é descartado quando é trocado por outro ou some.
    useEffect(() => () => rastro?.dispose?.(), [rastro]);
    // Sai da lista de posições da câmera ao desmontar.
    useEffect(() => () => registro?.current?.delete?.(tk.nome), [registro, tk.nome]);

    // Posição inicial (antes do primeiro quadro), sem passar `position` pelas props: senão cada mudança daria um salto.
    useLayoutEffect(() => {
        const g = grupo.current;
        if (g?.position?.set) g.position.set(atual.current[0], atual.current[1], atual.current[2]);
    }, []);

    useFrame((estado, delta) => {
        relogio.current += Math.min(delta, PASSO_MAXIMO);
        // ⌨️ Passo novo do teclado: trecho reto até lá. Emendando num passo do teclado que acabou (ou acaba) agora, sai do
        // fim dele no instante certo, então a velocidade é a mesma de um passo para o outro; senão sai de onde está.
        const prev = previsao?.current;
        if (prev && prev.seq !== seqVisto.current && prev.nome === tk.nome && efeito.current?.id) {
            seqVisto.current = prev.seq; // sendo arremessado: o passo não é desenhado (nem depois, quando o voo acabar)
        } else if (prev && prev.seq !== seqVisto.current && prev.nome === tk.nome) {
            seqVisto.current = prev.seq;
            const antes = trajeto.current;
            let origem = atual.current;
            let comeca = relogio.current;
            if (antes?.teclado && relogio.current - inicio.current >= antes.duracao) {
                origem = antes.pontos[antes.pontos.length - 1];
                comeca = Math.max(inicio.current + antes.duracao, relogio.current - PASSO_MAXIMO);
            }
            const novo = trajetoDoPassoDoTeclado(origem, [prev.x + 0.5, prev.alt, prev.y + 0.5], prev.ritmo);
            if (novo) {
                trajeto.current = novo;
                inicio.current = comeca;
                ultimoEraCurto.current = true;
            }
            previstas.current = [...previstas.current.filter(p => relogio.current - p.quando <= LEMBRAR_PREVISAO_POR), { chave: chaveDoDesenho(prev.x, prev.y, prev.alt), quando: relogio.current }].slice(-PREVISOES_LEMBRADAS);
            aguardando.current = true;
            ultimaPrevisaoEm.current = relogio.current;
        }
        // A previsão não se confirmou (passo recusado pelas regras): volta para onde elas dizem.
        if (aguardando.current && !trajeto.current && relogio.current - ultimaPrevisaoEm.current > PRAZO_DA_PREVISAO) {
            aguardando.current = false;
            previstas.current = []; // um eco que ainda chegue depois disso conta como movimento normal (anda até lá)
            const r = regras.current;
            const [cx, ca, cz] = atual.current;
            if (r && (Math.abs(cx - (r.x + 0.5)) > 1e-6 || Math.abs(cz - (r.y + 0.5)) > 1e-6 || Math.abs(ca - r.alt) > 1e-6)) {
                const volta = montarTrajeto({ x: cx - 0.5, y: cz - 0.5, alt: ca }, { x: r.x, y: r.y, alt: r.alt }, relevo.current);
                if (volta) { trajeto.current = volta; inicio.current = relogio.current; ultimoEraCurto.current = false; } else atual.current = [r.x + 0.5, r.alt, r.y + 0.5];
            }
        }
        const caminho = trajeto.current;
        let pulinho = 0;
        let tombo = 0;
        if (caminho) {
            const t = (relogio.current - inicio.current) / caminho.duracao;
            atual.current = posicaoNoTrajeto(caminho, t);
            pulinho = pulinhoNoTrajeto(caminho, t);
            if (caminho.arremesso) {
                tombo = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) * INCLINACAO_NO_ARREMESSO;
                const malha = malhaRastro.current;
                const total = malha?.geometry?.index?.count;
                if (total) malha.geometry.setDrawRange(0, Math.floor((progressoNoTrajeto(caminho, t) * total) / 6) * 6);
            }
            if (t >= 1) {
                if (caminho.arremesso) fimDoRastro.current = relogio.current;
                else fimDoUltimoTrajeto.current = relogio.current;
                trajeto.current = null;
                paradoDesde.current = relogio.current;
            }
        }
        // O rastro do arremesso some aos poucos depois que ele para.
        if (malhaRastro.current && fimDoRastro.current !== null) {
            const passou = (relogio.current - fimDoRastro.current) / SUMIR_RASTRO;
            malhaRastro.current.material.opacity = Math.max(0, 0.7 * (1 - passou));
            malhaRastro.current.visible = passou < 1;
        }
        const [x, alt, z] = atual.current;
        const altura = alt + pulinho + (trajeto.current ? 0 : flutuacao(alt, relogio.current - paradoDesde.current, fase));
        if (grupo.current) grupo.current.position.set(x, altura, z); // o grupo fica nos pés do standee
        // Reaproveita o mesmo vetor a cada quadro (sem criar lixo para o coletor).
        const mapa = registro?.current;
        if (mapa?.get) {
            const salvo = mapa.get(tk.nome);
            if (salvo) { salvo[0] = x; salvo[1] = altura; salvo[2] = z; } else mapa.set(tk.nome, [x, altura, z]);
        }
        const cam = estado?.camera?.position;
        // 🪂 No ar, inclina para o lado da curva (velocidade para a direita/esquerda de quem olha); no chão, reto.
        let alvoDaInclinacao = 0;
        const pulou = anterior.current && Math.hypot(x - anterior.current[0], z - anterior.current[1]) > 1; // apareceu direto em outro lugar
        if (cam && anterior.current && !pulou && delta > 0 && altura > ALTURA_PARA_PLANAR && !caminho?.arremesso) {
            const fx = x - cam.x; const fz = z - cam.z;
            const d = Math.hypot(fx, fz) || 1;
            const lateral = ((x - anterior.current[0]) * (-fz / d) + (z - anterior.current[1]) * (fx / d)) / delta;
            alvoDaInclinacao = inclinacaoDoVoo(lateral);
        }
        inclinacao.current += (alvoDaInclinacao - inclinacao.current) * (1 - Math.exp(-RAPIDEZ_DA_INCLINACAO * Math.min(delta, PASSO_MAXIMO)));
        if (anterior.current) { anterior.current[0] = x; anterior.current[1] = z; } else anterior.current = [x, z];
        if (placa.current && cam) {
            placa.current.rotation.y = anguloParaCamera(x, z, cam.x, cam.z);
            placa.current.rotation.z = tombo + inclinacao.current;
        }
        if (sombra.current) {
            sombra.current.visible = !escondido && altura > 0.05;
            sombra.current.position.set(x, 0.03, z);
            const encolhe = 1 / (1 + altura * 0.12); // quanto mais alto, menor e mais fraca a sombra
            sombra.current.scale.set(encolhe, encolhe, encolhe);
        }
        if (anelDaMira.current) {
            const pulso = 1 + 0.12 * Math.sin(relogio.current * PULSO_DA_MIRA);
            anelDaMira.current.scale.set(pulso, pulso, pulso);
        }
        if (linha.current) {
            linha.current.visible = !escondido && altura > 0.3;
            linha.current.position.set(x, altura / 2, z);
            linha.current.scale.set(1, Math.max(0.001, altura), 1);
        }
    });

    const clicar = useCallback((e) => {
        if (!aoClicar) return;
        e.stopPropagation();
        if (foiArraste(e?.delta)) return; // arrastou para girar a câmera: não foi um clique no personagem
        aoClicar(tk.nome);
    }, [aoClicar, tk.nome]);
    // Escondido (primeira pessoa) não recebe cliques: sem a função, o three nem testa o raio contra ele.
    const aoClicarNele = escondido ? undefined : clicar;

    return (
        <>
            <group ref={grupo} visible={!escondido}>
                {/* Base redonda na cor do jogador, com o retrato em cima (vista de cima, parece o token do 2D). */}
                <mesh castShadow receiveShadow position={[0, ALTURA_BASE / 2, 0]} onClick={aoClicarNele}>
                    <cylinderGeometry args={[RAIO_BASE, RAIO_BASE * 1.08, ALTURA_BASE, 32]} />
                    <meshStandardMaterial color={tk.cor} emissive={tk.cor} emissiveIntensity={0.25} roughness={0.5} metalness={0.2} />
                </mesh>
                {/* 🎯 Alvo dos meus ataques: anel vermelho no chão, em volta da base (vai junto com ele, voando ou andando). */}
                {mirado && !escondido && (
                    <mesh ref={anelDaMira} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
                        <ringGeometry args={[RAIO_BASE * 1.25, RAIO_BASE * 1.55, 40]} />
                        <meshBasicMaterial color={COR_DA_MIRA} transparent opacity={0.9} depthWrite={false} toneMapped={false} />
                    </mesh>
                )}
                {/* A placa (e o retrato da base, para não ficar de cabeça para baixo): giram só em pé para ficar de frente para a câmera (no useFrame). */}
                <group ref={placa}>
                    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, ALTURA_BASE + 0.003, 0]}>
                        <circleGeometry args={[RAIO_BASE * 0.86, 32]} />
                        <meshBasicMaterial key={texturas?.retrato?.uuid || 'sem-retrato'} map={texturas?.retrato || null} color={texturas ? COR_SEM_TINGIR : tk.cor} toneMapped={false} />
                    </mesh>
                    <mesh castShadow position={[0, ALTURA_BASE + ALTURA_PLACA / 2, 0]} onClick={aoClicarNele}>
                        <planeGeometry args={[LARGURA_PLACA, ALTURA_PLACA]} />
                        <meshBasicMaterial key={texturas?.placa?.uuid || 'sem-placa'} map={texturas?.placa || null} color={texturas ? COR_SEM_TINGIR : tk.cor} alphaTest={0.5} side={DoubleSide} toneMapped={false} />
                    </mesh>
                </group>
                {/* O nome fica preso pela borda de baixo no topo da placa (com a câmera inclinada, centrado ele tampava a imagem). */}
                {/* 🩸 Em cima do nome, os estados ativos (ícone + stacks; core/estadosNoStandee.js). Vulto não mostra. */}
                {!escondido && (
                    <Html position={[0, alturaDoRotulo(), 0]} style={{ pointerEvents: 'none' }}>
                        <div className="token3d-topo">
                            {!tk.vulto && temEstados && (
                                <div className="token3d-estados" aria-label={`Estados: ${descreverEstadosDoStandee(tk.estados)}`}>
                                    {tk.estados.itens.map(e => (
                                        <span key={e.id} className="token3d-estado" title={e.nome}>
                                            {e.icone}{e.stacks > 1 && <sup>{e.stacks}</sup>}
                                        </span>
                                    ))}
                                    {tk.estados.resto > 0 && <span className="token3d-estado token3d-estado-resto">+{tk.estados.resto}</span>}
                                </div>
                            )}
                            <div className={`token3d-rotulo${mirado ? ' mirado' : ''}`} style={{ borderColor: mirado ? COR_DA_MIRA : tk.cor }}>
                                {mirado ? '🎯 ' : ''}{tk.vulto ? '?' : `${tk.nome}${tk.z > 0 ? ` ☁️ ${tk.z}m` : ''}`}
                            </div>
                        </div>
                    </Html>
                )}
            </group>
            {/* Sombra no chão e linha de altura: só para quem está no ar. */}
            <mesh ref={sombra} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
                <circleGeometry args={[0.42, 24]} />
                <meshBasicMaterial color={COR_SOMBRA} transparent opacity={0.35} depthWrite={false} />
            </mesh>
            <mesh ref={linha} visible={false}>
                <cylinderGeometry args={[0.025, 0.025, 1, 6]} />
                <meshBasicMaterial color={tk.cor} transparent opacity={0.55} depthWrite={false} />
            </mesh>
            {/* 💥 Rastro do arremesso: vai aparecendo junto com o voo e some depois. */}
            {/* key: cada arremesso monta uma malha nova (material visível e opaco de novo; o anterior sumiu aos poucos). */}
            {rastro && (
                <mesh key={rastro.uuid} ref={malhaRastro} geometry={rastro}>
                    <meshBasicMaterial color={tk.cor} transparent opacity={0.7} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
                </mesh>
            )}
        </>
    );
}
