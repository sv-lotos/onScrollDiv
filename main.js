var onScrollDiv = (function () {

	var vw = 0, vh = 0;

	function parseDistance(value, defaultValue) {
		if (value === null || value === undefined) return defaultValue;
		value = value.trim();
		if (value === '') return defaultValue;

		var match = value.match(/^([+-]?(?:\d+\.?\d*|\.\d+))(px|vw|vh|vmin|vmax)?$/i);
		if (!match) return defaultValue;

		var num = parseFloat(match[1]);
		var unit = match[2] ? match[2].toLowerCase() : 'px';

		switch (unit) {
			case 'px':   return num;
			case 'vw':   return num * vw / 100;
			case 'vh':   return num * vh / 100;
			case 'vmin': return num * Math.min(vw, vh) / 100;
			case 'vmax': return num * Math.max(vw, vh) / 100;
			default:     return defaultValue;
		}
	}

	function getReferenceElement(el) {
		var tag = el.tagName.toLowerCase();
		if (tag !== 'script' && tag !== 'link') return el;

		var ref = el.previousElementSibling;

		while (ref && (ref.tagName.toLowerCase() === 'script' || ref.tagName.toLowerCase() === 'link')) {
			ref = ref.previousElementSibling;
		}

		return ref || el.parentElement || el;
	}

	function hasClass(el, name) {
		var classes = ' ' + (el.getAttribute('class') || '').replace(/\s+/g, ' ') + ' ';
		return classes.indexOf(' ' + name + ' ') !== -1;
	}

	function addClass(el, name) {
		if (hasClass(el, name)) return;

		var classes = (el.getAttribute('class') || '').replace(/^\s+|\s+$/g, '');
		el.setAttribute('class', classes ? classes + ' ' + name : name);
	}

	function removeClass(el, name) {
		var parts = (el.getAttribute('class') || '').split(/\s+/);
		var result = [];

		for (var i = 0; i < parts.length; i++) {
			if (parts[i] && parts[i] !== name) result.push(parts[i]);
		}

		el.setAttribute('class', result.join(' '));
	}

	function markLoaded(el) {
		addClass(el, '_loaded_');
	}

	function markError(el) {
		addClass(el, '_error_');
	}

	function getDelay(el) {
		var val = el.getAttribute('data-lazy-delay');
		if (!val) return 0;

		var d = parseInt(val, 10);
		return isNaN(d) ? 0 : Math.max(0, d);
	}

	function isInDocument(el) {
		return !!(document.documentElement &&
			document.documentElement.contains &&
			document.documentElement.contains(el));
	}

	function cleanValue(value) {
		if (value === null) return null;

		value = value.replace(/^\s+|\s+$/g, '');

		if (!value || value === 'undefined' || value === 'null') return null;

		return value;
	}

	function sameUrl(el, propName, targetUrl) {
		if (el.getAttribute(propName) === targetUrl) return true;

		var current = el[propName];
		if (!current) return false;
		if (current === targetUrl) return true;

		try {
			var anchor = document.createElement('a');
			anchor.href = targetUrl;
			return current === anchor.href;
		}
		catch (e) {
			return false;
		}
	}

	function sameUrlValue(value, targetUrl) {
		if (!value || !targetUrl) return false;
		if (value === targetUrl) return true;

		try {
			var anchor = document.createElement('a');
			anchor.href = value;
			var current = anchor.href;

			anchor.href = targetUrl;

			return current === anchor.href;
		}
		catch (e) {
			return false;
		}
	}

	function getLoadTarget(el) {
		var tag = el.tagName.toLowerCase();

		if (tag === 'source' && el.parentElement) {
			var parentTag = el.parentElement.tagName.toLowerCase();

			if (parentTag === 'video' || parentTag === 'audio') {
				return el.parentElement;
			}

			if (parentTag === 'picture') {
				var imgs = el.parentElement.getElementsByTagName('img');
				if (imgs && imgs.length) return imgs[0];
			}
		}

		return el;
	}

	function removeLazyAttributes(el, loadElement, loadHref) {
		if (loadElement) {
			el.removeAttribute('data-src');
			el.removeAttribute('data-srcset');
			el.removeAttribute('data-bg-src');
		}

		if (loadHref && el.tagName.toLowerCase() === 'link') {
			el.removeAttribute('data-href');
		}

		el.removeAttribute('data-lazy-loading');
	}

	function watchResource(el, tracker, checkExisting) {
		var tag = el.tagName.toLowerCase();
		var eventName = (tag === 'video' || tag === 'audio') ? 'loadeddata' : 'load';
		var finished = false;

		function finish(success) {
			if (finished) return;

			finished = true;

			el.removeEventListener(eventName, onLoad, false);
			el.removeEventListener('error', onFail, false);

			tracker(success);
		}

		function onLoad() {
			finish(true);
		}

		function onFail() {
			finish(false);
		}

		el.addEventListener(eventName, onLoad, false);
		el.addEventListener('error', onFail, false);

		if (checkExisting) {
			if (tag === 'img' && el.complete) {
				finish(el.naturalWidth > 0);
			}
			else if ((tag === 'video' || tag === 'audio') && el.readyState >= 2) {
				finish(true);
			}
			else if ((tag === 'video' || tag === 'audio') && el.error) {
				finish(false);
			}
			else if (tag === 'script' && /loaded|complete/i.test(el.readyState || '')) {
				finish(true);
			}
			else if (tag === 'script' && !el.readyState && document.readyState === 'complete') {
				finish(true);
			}
			else if (tag === 'link') {
				try {
					if (el.sheet || el.styleSheet) finish(true);
				}
				catch (e) {}
			}
		}
	}

	function watchImageClone(el) {
		if (el.__onScrollDivLoading || hasClass(el, '_loaded_')) return;

		el.__onScrollDivClone = true;
		el.__onScrollDivLoading = true;

		el.setAttribute('data-lazy-loading', 'true');

		watchResource(el, function(success) {
			el.__onScrollDivLoading = false;
			el.__onScrollDivClone = false;

			markLoaded(el);

			if (!success) markError(el);

			el.removeAttribute('data-lazy-loading');
		}, true);
	}

	function propagateImageClones(source, src, srcset) {
		var currentSrc = source.currentSrc || source.src || null;
		var images = document.getElementsByTagName('img');

		for (var i = 0; i < images.length; i++) {
			var img = images[i];

			if (img === source) continue;
			if (img.__onScrollDivLoading) continue;
			if (hasClass(img, '_loaded_')) continue;

			var dataSrc = cleanValue(img.getAttribute('data-src'));
			var dataSrcset = cleanValue(img.getAttribute('data-srcset'));

			var actualMatch = false;
			var lazyMatch = false;

			if (src !== null) {
				if (sameUrl(img, 'src', src)) {
					actualMatch = true;
				}

				if (dataSrc !== null && sameUrlValue(dataSrc, src)) {
					lazyMatch = true;
				}
			}

			if (srcset !== null) {
				if (img.getAttribute('srcset') === srcset) {
					actualMatch = true;
				}

				if (dataSrcset === srcset) {
					lazyMatch = true;
				}
			}

			if (currentSrc && sameUrlValue(img.currentSrc, currentSrc)) {
				actualMatch = true;
			}

			if (!actualMatch && !lazyMatch) continue;

			img.__onScrollDivClone = true;

			if (lazyMatch) {
				activateTasks(img, true, false);

				if (img.__onScrollDivLoading || hasClass(img, '_loaded_')) {
					continue;
				}

				img.__onScrollDivClone = false;
			}

			watchImageClone(img);
		}
	}

	function createTracker(el, count, loadElement, loadHref, syncClones, src, srcset) {
		var left = count;
		var failed = false;
		var finished = false;

		el.__onScrollDivLoading = true;
		el.setAttribute('data-lazy-loading', 'true');

		return function(success) {
			if (finished) return;

			if (!success) failed = true;

			left--;

			if (left <= 0) {
				finished = true;

				markLoaded(el);

				if (failed) markError(el);

				removeLazyAttributes(el, loadElement, loadHref);

				el.__onScrollDivLoading = false;
				el.__onScrollDivClone = false;

				if (syncClones) {
					propagateImageClones(el, src, srcset);
				}
			}
		};
	}

	function preloadImage(url, callback) {
		var image = new Image();
		var finished = false;

		function finish(success) {
			if (finished) return;

			finished = true;

			image.onload = null;
			image.onerror = null;

			callback(success);
		}

		image.onload = function() {
			finish(true);
		};

		image.onerror = function() {
			finish(false);
		};

		image.src = url;

		if (image.complete) {
			finish(image.naturalWidth > 0);
		}
	}

	function escapeCssUrl(value) {
		return value.replace(/\\/g, '\\\\')
			.replace(/"/g, '\\"')
			.replace(/[\r\n\f]/g, ' ');
	}

	function activateTasks(el, loadElement, loadHref) {
		var tag = el.tagName.toLowerCase();

		if (el.__onScrollDivLoading) return;

		if (loadElement && hasClass(el, 'lazy-bg') && !hasClass(el, 'lazy-done')) {
			removeClass(el, 'lazy-bg');
			addClass(el, 'lazy-done');
		}

		var rawSrc = loadElement ? el.getAttribute('data-src') : null;
		var rawSrcset = loadElement ? el.getAttribute('data-srcset') : null;
		var rawBg = loadElement && tag !== 'script' ? el.getAttribute('data-bg-src') : null;
		var rawHref = loadHref ? el.getAttribute('data-href') : null;

		var src = cleanValue(rawSrc);
		var srcset = cleanValue(rawSrcset);
		var bgSrc = cleanValue(rawBg);
		var href = cleanValue(rawHref);

		if (href !== null && tag !== 'link') {
			href = href.replace(/-inner_redirect-/g, '');
		}

		if (rawSrc !== null && src === null) el.removeAttribute('data-src');
		if (rawSrcset !== null && srcset === null) el.removeAttribute('data-srcset');
		if (rawBg !== null && bgSrc === null) el.removeAttribute('data-bg-src');
		if (rawHref !== null && href === null) el.removeAttribute('data-href');

		var hasSrc = src !== null;
		var hasSrcset = srcset !== null;
		var hasBg = bgSrc !== null;

		var hasSourceResource = hasSrc || (hasSrcset && tag !== 'script');

		var hasLinkHref = loadHref && tag === 'link' && href !== null;

		if (loadHref && tag !== 'link' && href !== null) {
			el.removeAttribute('data-href');

			if (!sameUrl(el, 'href', href)) {
				el.setAttribute('href', href);
			}
		}

		var count = 0;

		if (hasSourceResource) count++;
		if (hasBg) count++;
		if (hasLinkHref) count++;

		if (count === 0) {
			if (loadElement) {
				if (rawSrc !== null) el.removeAttribute('data-src');
				if (rawSrcset !== null) el.removeAttribute('data-srcset');
				if (rawBg !== null) el.removeAttribute('data-bg-src');
			}

			el.removeAttribute('data-lazy-loading');

			return;
		}

		var syncClones =
			tag === 'img' &&
			hasSourceResource &&
			!hasLinkHref &&
			!el.__onScrollDivClone;

		var tracker = createTracker(
			el,
			count,
			loadElement,
			loadHref,
			syncClones,
			src,
			srcset
		);

		var sourceTarget = null;
		var sourceSame = true;
		var sourceChanged = false;

		if (hasSourceResource) {
			sourceTarget = getLoadTarget(el);

			if (hasSrc && !sameUrl(el, 'src', src)) {
				sourceSame = false;
			}

			if (hasSrcset && el.getAttribute('srcset') !== srcset) {
				sourceSame = false;
			}

			watchResource(sourceTarget, tracker, sourceSame);
		}

		var hrefSame = false;

		if (hasLinkHref) {
			hrefSame = sameUrl(el, 'href', href);
			watchResource(el, tracker, hrefSame);
		}

		if (rawSrcset !== null && hasSrcset) {
			if (el.getAttribute('srcset') !== srcset) {
				el.setAttribute('srcset', srcset);
				sourceChanged = true;
			}
		}

		if (rawSrc !== null && hasSrc) {
			if (!sameUrl(el, 'src', src)) {
				el.setAttribute('src', src);
				sourceChanged = true;
			}
		}

		if (sourceChanged && sourceTarget) {
			var targetTag = sourceTarget.tagName.toLowerCase();

			if ((targetTag === 'video' || targetTag === 'audio') && sourceTarget.load) {
				sourceTarget.load();
			}
		}

		if (rawHref !== null && tag === 'link' && href !== null) {
			if (!hrefSame) el.setAttribute('href', href);
		}

		if (hasBg) {
			preloadImage(bgSrc, function(success) {
				if (success && el.style) {
					try {
						el.style.backgroundImage = 'url("' + escapeCssUrl(bgSrc) + '")';
						tracker(true);
					}
					catch (e) {
						tracker(false);
					}
				}
				else {
					tracker(false);
				}
			});
		}
	}

	function processElement(el, ignoreDelay) {
		if (el.__onScrollDivLoading) return;

		var tag = el.tagName.toLowerCase();

		var hasElementTask;

		if (tag === 'script') {
			hasElementTask = el.hasAttribute('data-src') || el.hasAttribute('data-srcset');
		}
		else {
			hasElementTask =
				el.hasAttribute('data-src') ||
				el.hasAttribute('data-srcset') ||
				el.hasAttribute('data-bg-src') ||
				(hasClass(el, 'lazy-bg') && !hasClass(el, 'lazy-done'));
		}

		var hasHrefTask = tag !== 'script' && el.hasAttribute('data-href');

		if (!hasElementTask && !hasHrefTask) return;

		var ref = (tag === 'script' || tag === 'link') ? getReferenceElement(el) : el;
		var rect = ref.getBoundingClientRect();

		var shouldLoadElement = false;
		var shouldLoadHref = false;
		var topDist = 0;

		if ((hasElementTask && tag !== 'script') || (hasHrefTask && tag !== 'link')) {
			topDist = parseDistance(el.getAttribute('data-distance-top'), 768);
		}

		if (hasElementTask) {
			if (tag === 'script') {
				shouldLoadElement = rect.top < vh;
			}
			else {
				var bottomDist = parseDistance(el.getAttribute('data-distance-bottom'), -768);

				shouldLoadElement =
					topDist > rect.top - vh &&
					bottomDist < rect.bottom;
			}
		}

		if (hasHrefTask) {
			if (tag === 'link') {
				shouldLoadHref = rect.top < vh;
			}
			else {
				var bottomDistHref = parseDistance(el.getAttribute('data-distance-bottom'), -320);

				shouldLoadHref =
					topDist > rect.top - vh &&
					bottomDistHref < rect.bottom;
			}
		}

		if (!shouldLoadElement && !shouldLoadHref) return;

		if (!ignoreDelay && el.hasAttribute('data-lazy-pending')) return;

		var delay = ignoreDelay ? 0 : getDelay(el);

		if (delay > 0) {
			el.setAttribute('data-lazy-pending', 'true');

			setTimeout(function() {
				el.removeAttribute('data-lazy-pending');

				if (isInDocument(el)) {
					processElement(el, true);
				}
			}, delay);

			return;
		}

		activateTasks(el, shouldLoadElement, shouldLoadHref);
	}

	return function onScrollDiv() {

		vw = window.innerWidth ||
			(document.documentElement && document.documentElement.clientWidth) || 0;

		vh = window.innerHeight ||
			(document.documentElement && document.documentElement.clientHeight) || 0;

		var nodes = document.querySelectorAll(
			'[data-src],[data-srcset],.lazy-bg,[data-bg-src],[data-href]'
		);

		for (var i = 0, len = nodes.length; i < len; i++) {
			processElement(nodes[i], false);
		}

	};
})();
