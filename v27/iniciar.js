// Inicia uma versão do Metaverso DOGMA dentro do site. O endereço do
// Metaverso é dogma.music/metaverso; essa página abre o carregador /jogo/ por
// dentro (num quadro), e o carregador chama este arquivo.
//
// Este arquivo vai junto de cada versão publicada (tools/publicar_web.py o copia
// para a pasta v<N>/). Quem o chama é o carregador fixo do site
// (web/site/jogo/index.html), que antes lê o versao.json e deixa em
// window.DOGMA_JOGO = { cdn, versao, pasta, base }.
//
// A página é do site, então o jogo continua na mesma origem das rotas
// (/api/dogmaverse/...) e a sessão de quem está conectado chega a ele. Só os
// arquivos pesados (wasm, pck, worklets) vêm de fora, do endereço "base".
//
// Também procura versão nova a cada 5 minutos e quando a aba volta a ficar
// visível. Quando acha, marca DOGMA_JOGO.nova; o jogo (scripts/atualizacao.gd)
// lê essa marca e mostra o aviso com o botão de recarregar.
//
// O PORTÃO (manutenção e acesso com senha). Antes de baixar o jogo, lê o
// estado.json na raiz do endereço das versões:
//   { "modo": "aberto" | "manutencao" | "senha", "mensagem": "...", "senha": "<sha-256>" }
// "manutencao" mostra a mensagem e só a equipe entra, com a senha; "senha"
// pede a senha a todo mundo (evento fechado, teste). Sem o arquivo, está
// aberto. Quem liga e desliga é o dono, pelo botão do GitHub (Actions →
// "Acesso ao Metaverso"), que roda tools/publicar_web.py estado. A senha é uma
// tranca leve: segura o público, não quem lê o código da página.
//
// A CONTA (pedido do usuário, 20/12/2026: "não era pra acessar sem ter
// login... a versão online não pode"). O Metaverso online só baixa para quem
// entrou na DOGMA. Quem decide é o site:
//   - o /jogo/ aberto direto (fora do quadro da página /metaverso) volta para
//     /metaverso, que manda quem não pode para o login ou para /em-construcao;
//   - antes de baixar, a rota da conta (/api/dogmaverse/v1/eu) tem de dizer
//     "conectado". Sem isso, a tela pede para entrar e nada do jogo baixa.
// No computador de quem desenvolve (localhost) não confere, a não ser com
// ?conta=1 na página, que faz tudo como no site.
(function () {
	'use strict';
	var J = window.DOGMA_JOGO;
	if (!J || !J.base) {
		return;
	}
	var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/.test(location.hostname);
	var COMO_SITE = !LOCAL || new URLSearchParams(location.search).get('conta') === '1';
	var ROTA_EU = '/api/dogmaverse/v1/eu';
	var PAGINA_METAVERSO = '/metaverso';
	var PAGINA_ENTRAR = '/auth';
	// aberto direto, fora do quadro: o endereço do Metaverso é /metaverso
	// (o referrer evita ir e voltar sem fim se um dia a página abrir o /jogo/ inteiro)
	var veioDoMetaverso = /\/metaverso\/?$/.test(String(document.referrer).replace(/[?#].*$/, ''));
	if (COMO_SITE && window.top === window.self && !veioDoMetaverso) {
		location.replace(PAGINA_METAVERSO);
		return;
	}
	var CADA_MS = 5 * 60 * 1000;

	// A tela de carregamento, com a mesma cara da tela "CARREGANDO O MUNDO" do
	// jogo (scripts/carregando.gd): o rótulo da marca, DOGMA em verde, a barra
	// do kit 9-slice e o que está acontecendo. Fonte e barra vêm da pasta tela/.
	var T = J.base + 'tela/';
	var css = document.createElement('style');
	css.textContent = [
		"@font-face{font-family:'DogmaSilk';src:url('" + T + "Silkscreen-Regular.ttf') format('truetype');font-weight:400}",
		"@font-face{font-family:'DogmaSilk';src:url('" + T + "Silkscreen-Bold.ttf') format('truetype');font-weight:700}",
		'html,body{margin:0;height:100%;background:#10120f;overflow:hidden;touch-action:none}',
		'#canvas{display:block;margin:0;outline:none}',
		'#dogma-status{position:fixed;inset:0;z-index:10;display:flex;flex-direction:column;align-items:center;justify-content:center;',
		"background:#10120f;color:#d6dad0;font-family:'DogmaSilk',monospace;font-weight:700;text-align:center;",
		'padding:16px;box-sizing:border-box;transition:opacity .4s;-webkit-font-smoothing:none;font-smooth:never}',
		'#dogma-status.saindo{opacity:0;pointer-events:none}',
		'#dogma-rotulo{color:#7a8272;font-size:16px;letter-spacing:2px;white-space:nowrap}',
		'#dogma-nome{color:#c7f14c;font-size:72px;line-height:96px;letter-spacing:6px;margin:18px 0 40px}',
		'#dogma-barra{width:min(420px,84vw);height:24px;box-sizing:border-box;position:relative;',
		"border:solid transparent;border-width:4px 6px;border-image:url('" + T + "barra_fundo.png') 4 6 fill / 4px 6px repeat;image-rendering:pixelated}",
		'#dogma-cheia{position:absolute;left:-6px;top:-4px;bottom:-4px;width:12px;box-sizing:border-box;',
		"border:solid transparent;border-width:4px 6px;border-image:url('" + T + "barra_cheia.png') 4 6 fill / 4px 6px repeat;",
		'image-rendering:pixelated;animation:dogma-vivo 2.4s ease-in-out infinite}',
		'@keyframes dogma-vivo{0%,100%{filter:brightness(1) hue-rotate(0deg)}50%{filter:brightness(1.25) hue-rotate(-18deg)}}',
		'#dogma-texto{margin-top:18px;font-size:16px;letter-spacing:2px;color:#d6dad0}',
		'#dogma-pe{position:fixed;left:16px;right:16px;bottom:24px;display:flex;justify-content:space-between;',
		'color:#7a8272;font-size:16px;letter-spacing:2px}',
		'#dogma-portao{margin-top:28px;display:flex;flex-direction:column;align-items:center;gap:14px}',
		'#dogma-portao .linha{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}',
		"#dogma-portao input,#dogma-portao button{font-family:'DogmaSilk',monospace;font-weight:700;font-size:16px;letter-spacing:2px;",
		'height:40px;box-sizing:border-box;border:2px solid #c7f14c;border-radius:0;outline:none}',
		'#dogma-portao input{background:#10120f;color:#d6dad0;padding:0 12px;width:min(260px,70vw)}',
		'#dogma-portao button{background:#c7f14c;color:#10120f;padding:0 16px;cursor:pointer}',
		'#dogma-portao button.leve{background:none;border-color:transparent;color:#7a8272}',
		'#dogma-portao .erro{color:#f1a94c;font-size:16px;letter-spacing:2px;min-height:20px}',
		'#dogma-faixa{position:fixed;left:0;right:0;top:0;z-index:20;background:#10120f;border-bottom:2px solid #c7f14c;',
		"color:#c7f14c;font-family:'DogmaSilk',monospace;font-weight:700;font-size:16px;letter-spacing:2px;text-align:center;padding:10px 16px}",
		'@media (max-width:600px){#dogma-nome{font-size:48px;line-height:64px}#dogma-rotulo,#dogma-texto,#dogma-pe{font-size:12px;letter-spacing:1px}}',
	].join('');
	document.head.appendChild(css);

	var antigo = document.getElementById('dogma-aviso');
	if (antigo) {
		antigo.remove();
	}
	var canvas = document.createElement('canvas');
	canvas.id = 'canvas';
	canvas.tabIndex = 0;
	canvas.textContent = 'O seu navegador não abre o Metaverso (falta WebGL).';
	document.body.appendChild(canvas);

	var status = document.createElement('div');
	status.id = 'dogma-status';
	status.innerHTML = '<div id="dogma-rotulo">—  METAVERSO  ·  MÚSICA ALTERNATIVA</div>'
		+ '<div id="dogma-nome">DOGMA</div>'
		+ '<div id="dogma-barra"><div id="dogma-cheia"></div></div>'
		+ '<div id="dogma-texto"></div>'
		+ '<div id="dogma-pe"><span>DOGMA.MUSIC</span><span></span></div>';
	document.body.appendChild(status);
	var barraFundo = status.querySelector('#dogma-barra');
	var cheia = status.querySelector('#dogma-cheia');
	var texto = status.querySelector('#dogma-texto');
	status.querySelector('#dogma-pe span:last-child').textContent = 'VERSÃO ' + J.versao;
	texto.textContent = 'BAIXANDO O METAVERSO';

	// a barra: 0 a 90% enquanto baixa; o resto é o motor abrindo
	function encher(fracao) {
		var w = barraFundo.clientWidth + 12;
		cheia.style.width = Math.max(12, Math.round(w * Math.min(1, fracao))) + 'px';
	}
	var saiu = false;
	function tirarTela() {
		if (saiu) {
			return;
		}
		saiu = true;
		encher(1);
		setTimeout(function () {
			status.classList.add('saindo');
			setTimeout(function () { status.remove(); }, 450);
		}, 200);
	}
	// o jogo chama quando a primeira cena já está na tela (scripts/carregando.gd)
	J.pronto = tirarTela;

	function falhou(err) {
		console.error(err);
		var msg = (err && err.message) ? err.message : String(err || 'erro desconhecido');
		barraFundo.style.display = 'none';
		texto.style.color = '#d6dad0';
		texto.textContent = 'Não deu para abrir o Metaverso agora. Recarregue a página em instantes. (' + msg + ')';
	}

	function carregarScript(src) {
		return new Promise(function (ok, erro) {
			var s = document.createElement('script');
			// modo CORS: funciona mesmo se o site ligar o isolamento (COEP)
			s.crossOrigin = 'anonymous';
			s.src = src;
			s.onload = ok;
			s.onerror = function () { erro(new Error('não baixou ' + src)); };
			document.head.appendChild(s);
		});
	}

	function procurarVersaoNova() {
		fetch(J.cdn + '/versao.json', { cache: 'no-store' })
			.then(function (r) { return r.ok ? r.json() : null; })
			.then(function (v) {
				if (v && v.versao !== undefined && String(v.versao) !== String(J.versao)) {
					J.nova = String(v.versao);
				}
			})
			.catch(function () { /* sem rede: tenta na próxima */ });
	}
	J.recarregar = function () {
		window.location.reload();
	};

	// ───── a conta: o Metaverso online só abre para quem entrou ─────
	function tokenDoSite() {
		try {
			var t = localStorage.getItem('auth_token') || '';
			return /^[A-Za-z0-9._~+\/=-]{16,512}$/.test(t) ? t : '';
		} catch (e) {
			return '';
		}
	}
	// 'sim' (pode entrar), 'entrar' (não entrou na conta), 'fechado' (o site
	// está em construção para esta conta) ou 'rede' (não deu para perguntar)
	function lerConta() {
		var cab = {};
		var t = tokenDoSite();
		if (t) {
			cab.Authorization = 'Bearer ' + t;
		}
		return fetch(ROTA_EU, { cache: 'no-store', credentials: 'same-origin', headers: cab })
			.then(function (r) {
				return r.json().catch(function () { return null; }).then(function (j) {
					if (r.ok && j && j.conectado === true) {
						return 'sim';
					}
					if (j && j.motivo === 'em_construcao') {
						return t ? 'fechado' : 'entrar';
					}
					if (r.status === 401 || r.status === 403 || (r.ok && j && j.conectado === false)) {
						return 'entrar';
					}
					return 'rede';
				});
			})
			.catch(function () { return 'rede'; });
	}
	// Mostra a porta da conta e só devolve quando a conta pode entrar. Confere
	// de novo a cada 20 s e quando a aba volta a ficar visível (a pessoa entrou
	// na conta em outra aba).
	function portaDaConta(estado) {
		return new Promise(function (passar) {
			barraFundo.style.display = 'none';
			var caixa = document.createElement('div');
			caixa.id = 'dogma-portao';
			caixa.innerHTML = '<div class="linha"><button type="button">ENTRAR NA DOGMA</button></div>';
			status.insertBefore(caixa, status.querySelector('#dogma-pe'));
			var botao = caixa.querySelector('button');
			var atual = estado;
			var relogio = 0;
			function arrumar() {
				botao.style.display = atual === 'entrar' ? '' : 'none';
				if (atual === 'fechado') {
					texto.textContent = 'O METAVERSO ESTÁ EM CONSTRUÇÃO.';
				} else if (atual === 'rede') {
					texto.textContent = 'NÃO DEU PARA CONFERIR A SUA CONTA. TENTANDO DE NOVO.';
				} else {
					texto.textContent = 'ENTRE NA SUA CONTA DOGMA PARA ABRIR O METAVERSO.';
				}
			}
			function conferir() {
				lerConta().then(function (n) {
					if (n !== 'sim') {
						atual = n;
						arrumar();
						return;
					}
					clearInterval(relogio);
					document.removeEventListener('visibilitychange', aoVoltar);
					caixa.remove();
					barraFundo.style.display = '';
					texto.textContent = 'BAIXANDO O METAVERSO';
					passar();
				});
			}
			function aoVoltar() {
				if (document.visibilityState === 'visible') {
					conferir();
				}
			}
			botao.onclick = function () {
				try {
					window.top.location.href = PAGINA_ENTRAR;
				} catch (e) {
					window.open(PAGINA_ENTRAR, '_blank', 'noopener');
				}
			};
			arrumar();
			relogio = setInterval(conferir, 20 * 1000);
			document.addEventListener('visibilitychange', aoVoltar);
		});
	}
	function conferirConta() {
		if (!COMO_SITE) {
			return Promise.resolve(null);
		}
		texto.textContent = 'CONFERINDO A SUA CONTA';
		return lerConta().then(function (c) {
			if (c === 'sim') {
				texto.textContent = 'BAIXANDO O METAVERSO';
				return null;
			}
			return portaDaConta(c);
		});
	}

	// ───── o portão: manutenção e acesso com senha ─────
	var PASSE = 'dogma_passe';
	function lerEstado() {
		return fetch(J.cdn + '/estado.json', { cache: 'no-store' })
			.then(function (r) { return r.ok ? r.json() : null; })
			.catch(function () { return null; });
	}
	function passeGuardado() {
		try {
			return localStorage.getItem(PASSE) || '';
		} catch (e) {
			return '';
		}
	}
	// fechado para esta pessoa? (quem já deu a senha certa neste navegador passa)
	function fechado(e) {
		if (!e || (e.modo !== 'manutencao' && e.modo !== 'senha')) {
			return false;
		}
		return !(e.senha && passeGuardado() === e.senha);
	}
	function resumo(txt) {
		var dados = new TextEncoder().encode('dogma-acesso:' + txt);
		return crypto.subtle.digest('SHA-256', dados).then(function (b) {
			return Array.prototype.map.call(new Uint8Array(b), function (x) {
				return ('0' + x.toString(16)).slice(-2);
			}).join('');
		});
	}
	function fraseDoEstado(e) {
		if (e.mensagem) {
			return String(e.mensagem).toUpperCase();
		}
		return e.modo === 'senha' ? 'ACESSO FECHADO. ENTRE COM A SENHA.' : 'O METAVERSO ESTÁ EM MANUTENÇÃO. VOLTAMOS JÁ.';
	}
	// Mostra o portão na tela de carregamento e só devolve quando a pessoa pode
	// entrar: deu a senha certa, ou o Metaverso reabriu (confere a cada minuto).
	function portao(e) {
		return new Promise(function (passar) {
			barraFundo.style.display = 'none';
			var caixa = document.createElement('div');
			caixa.id = 'dogma-portao';
			caixa.innerHTML = '<button class="leve" type="button">ACESSO DA EQUIPE</button>'
				+ '<form class="linha" style="display:none"><input type="password" autocomplete="off" placeholder="SENHA">'
				+ '<button type="submit">ENTRAR</button></form><div class="erro"></div>';
			status.insertBefore(caixa, status.querySelector('#dogma-pe'));
			var abre = caixa.querySelector('button.leve');
			var form = caixa.querySelector('form');
			var campo = caixa.querySelector('input');
			var erro = caixa.querySelector('.erro');
			var atual = e;
			function mostrarCampo() {
				abre.style.display = 'none';
				form.style.display = 'flex';
			}
			function arrumar() {
				texto.textContent = fraseDoEstado(atual);
				if (!atual.senha) {
					abre.style.display = 'none';
					form.style.display = 'none';
				} else if (atual.modo === 'senha') {
					mostrarCampo();
				}
			}
			var relogio = 0;
			function entrar() {
				clearInterval(relogio);
				caixa.remove();
				barraFundo.style.display = '';
				texto.textContent = 'BAIXANDO O METAVERSO';
				passar();
			}
			abre.onclick = function () {
				mostrarCampo();
				campo.focus();
			};
			form.onsubmit = function (ev) {
				ev.preventDefault();
				erro.textContent = '';
				resumo(campo.value).then(function (h) {
					if (atual.senha && h === atual.senha) {
						try {
							localStorage.setItem(PASSE, h);
						} catch (x) { /* navegador sem armazenamento: vale só agora */ }
						entrar();
					} else {
						erro.textContent = 'SENHA ERRADA';
						campo.value = '';
					}
				}).catch(function () {
					erro.textContent = 'ESTE NAVEGADOR NÃO CONFERE A SENHA';
				});
			};
			arrumar();
			relogio = setInterval(function () {
				lerEstado().then(function (n) {
					if (!fechado(n)) {
						entrar();
					} else {
						atual = n;
						arrumar();
					}
				});
			}, 60 * 1000);
		});
	}
	// Com o jogo aberto: se o Metaverso fechar, uma faixa avisa quem está
	// dentro (ninguém é tirado do jogo). J.fechado fica para o jogo ler.
	function vigiarEstado() {
		lerEstado().then(function (e) {
			var faixa = document.getElementById('dogma-faixa');
			J.fechado = fechado(e) ? e.modo : '';
			if (!J.fechado) {
				if (faixa) {
					faixa.remove();
				}
				return;
			}
			if (!faixa) {
				faixa = document.createElement('div');
				faixa.id = 'dogma-faixa';
				document.body.appendChild(faixa);
			}
			faixa.textContent = fraseDoEstado(e);
		});
	}

	conferirConta().then(lerEstado).then(function (e) {
		return fechado(e) ? portao(e) : null;
	}).then(function () {
		return Promise.all([
		fetch(J.base + 'config.json', { cache: 'no-cache' }).then(function (r) {
			if (!r.ok) {
				throw new Error('config.json ' + r.status);
			}
			return r.json();
		}),
		carregarScript(J.base + 'index.js'),
		]);
	}).then(function (res) {
		var cfg = res[0];
		var faltam = Engine.getMissingFeatures({ threads: false });
		if (faltam.length) {
			throw new Error('o navegador não tem: ' + faltam.join(', '));
		}
		// O motor acha o wasm e os worklets pelo "executable"; com o endereço
		// inteiro, eles vêm da pasta da versão. Os tamanhos servem à barra.
		var exe = J.base + 'index';
		var tamanhos = {};
		tamanhos[exe + '.wasm'] = (cfg.fileSizes || {})['index.wasm'];
		tamanhos[exe + '.pck'] = (cfg.fileSizes || {})['index.pck'];
		cfg.executable = exe;
		cfg.fileSizes = tamanhos;
		cfg.canvas = canvas;
		cfg.onProgress = function (atual, total) {
			if (atual > 0 && total > 0) {
				encher(0.9 * atual / total);
				texto.textContent = 'BAIXANDO O METAVERSO  ' + Math.round(atual / 1e6) + ' / ' + Math.round(total / 1e6) + ' MB';
				if (atual >= total) {
					texto.textContent = 'ABRINDO O METAVERSO';
				}
			}
		};
		var engine = new Engine(cfg);
		// O pacote baixa do endereço inteiro, mas entra no disco do jogo com o
		// nome curto, que é o que o --main-pack procura.
		return Promise.all([
			engine.init(exe),
			engine.preloadFile(exe + '.pck', 'index.pck'),
		]).then(function () {
			return engine.start({ args: ['--main-pack', 'index.pck'].concat(cfg.args || []) });
		});
	}).then(function () {
		texto.textContent = 'ABRINDO O METAVERSO';
		encher(0.95);
		// se o jogo não avisar (versão antiga), a tela sai assim mesmo
		setTimeout(tirarTela, 15000);
		setInterval(procurarVersaoNova, CADA_MS);
		setInterval(vigiarEstado, CADA_MS);
		document.addEventListener('visibilitychange', function () {
			if (document.visibilityState === 'visible') {
				procurarVersaoNova();
				vigiarEstado();
			}
		});
	}, falhou);
}());
