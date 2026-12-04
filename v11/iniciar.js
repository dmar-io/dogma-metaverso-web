// Inicia uma versão do Metaverso DOGMA na página do site (dogma.music/jogo/).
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
(function () {
	'use strict';
	var J = window.DOGMA_JOGO;
	if (!J || !J.base) {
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

	Promise.all([
		fetch(J.base + 'config.json', { cache: 'no-cache' }).then(function (r) {
			if (!r.ok) {
				throw new Error('config.json ' + r.status);
			}
			return r.json();
		}),
		carregarScript(J.base + 'index.js'),
	]).then(function (res) {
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
		document.addEventListener('visibilitychange', function () {
			if (document.visibilityState === 'visible') {
				procurarVersaoNova();
			}
		});
	}, falhou);
}());
