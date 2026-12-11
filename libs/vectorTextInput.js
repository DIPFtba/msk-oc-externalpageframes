const STYLE_ID = 'vectorTextInput-style';

const CSS = `
.vti-frame {
	position: fixed;
	z-index: 100000;
	box-sizing: border-box;
	padding: 10px 14px 8px 14px;
	background: #fff;
	border: 1px solid #4a90e2;
	border-radius: 14px;
	box-shadow: 0 4px 14px rgba(0,0,0,0.18);
	font-family: sans-serif;
}
.vti-row {
	display: flex;
	align-items: center;
	gap: 10px;
}
.vti-input {
	box-sizing: border-box;
	width: 90px;
	height: 34px;
	padding: 0 8px;
	font-size: 18px;
	font-style: italic;
	color: #222;
	border: 1px solid #4a90e2;
	border-radius: 6px;
	outline: none;
}
.vti-input::placeholder { color: #999; }
.vti-input:focus { box-shadow: 0 0 0 2px rgba(74,144,226,0.35); }
.vti-btn {
	box-sizing: border-box;
	width: 48px;
	height: 44px;
	padding: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	background: #fff;
	border: 1px solid #ddd;
	border-radius: 8px;
	cursor: pointer;
	color: #222;
}
.vti-btn:hover { background: #f2f6fb; }
.vti-btn.vti-active { background: #dbeafe; border-color: #4a90e2; color: #1d4f91; }
.vti-hint {
	margin-top: 8px;
	font-size: 12px;
	color: #777;
	white-space: nowrap;
}
`;

const VECTOR_ICON =
	'<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">' +
	'<text x="5" y="22" font-family="serif" font-size="20" font-style="italic" font-weight="bold" fill="currentColor">a</text>' +
	'<path d="M5 6 H18 M14.5 3 L18.5 6 L14.5 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
	'</svg>';

export class vectorTextInput {

	// opts: {
	//   stage: Konva.Stage,	// optional; if given, 'pos' of open() is in stage coordinates, otherwise in viewport (client) coordinates
	//   placeholder, hint, vectorTitle, maxLength, inputWidth
	// }
	constructor ( opts = {} ) {
		const defaults = {
			stage: null,
			placeholder: 'z. B. a',
			hint: 'Enter = bestätigen · Esc = abbrechen',
			vectorTitle: 'Vektor (Pfeil über dem Buchstaben)',
			maxLength: null,
			inputWidth: null,
		};
		this.opts = Object.assign( {}, defaults, opts );
		this._session = null;
	}

	// Opens the input frame centered at 'pos' ({x,y}).
	// Returns a Promise resolving to { text, vector } on Enter,
	// or to null if cancelled (Esc, click outside, close() or another open()).
	open ( text = '', vector = false, pos = { x: 0, y: 0 } ) {

		this.close();
		this._injectStyle();

		return new Promise( resolve => {

			const client = this._toClientPos( pos );
			let vec = !!vector;

			const frame = document.createElement( 'div' );
			frame.className = 'vti-frame';

			const row = document.createElement( 'div' );
			row.className = 'vti-row';

			const input = document.createElement( 'input' );
			input.type = 'text';
			input.className = 'vti-input';
			input.value = text ?? '';
			input.placeholder = this.opts.placeholder;
			input.autocomplete = 'off';
			input.spellcheck = false;
			if ( this.opts.maxLength ) input.maxLength = this.opts.maxLength;
			if ( this.opts.inputWidth ) input.style.width = this.opts.inputWidth + 'px';

			const btn = document.createElement( 'button' );
			btn.type = 'button';
			btn.className = 'vti-btn';
			btn.title = this.opts.vectorTitle;
			btn.innerHTML = VECTOR_ICON;
			const syncBtn = () => {
				btn.classList.toggle( 'vti-active', vec );
				btn.setAttribute( 'aria-pressed', String( vec ) );
			};
			syncBtn();

			const hint = document.createElement( 'div' );
			hint.className = 'vti-hint';
			hint.textContent = this.opts.hint;

			row.append( input, btn );
			frame.append( row, hint );
			document.body.appendChild( frame );

			// center frame at position, keep it inside the viewport
			const r = frame.getBoundingClientRect();
			const margin = 4;
			const left = Math.max( margin, Math.min( client.x - r.width / 2, window.innerWidth - r.width - margin ) );
			const top = Math.max( margin, Math.min( client.y - r.height / 2, window.innerHeight - r.height - margin ) );
			frame.style.left = left + 'px';
			frame.style.top = top + 'px';

			const finish = result => {
				if ( this._session?.frame !== frame ) return;
				this._session = null;
				document.removeEventListener( 'pointerdown', onOutside, true );
				frame.remove();
				resolve( result );
			};

			const onOutside = ev => {
				if ( !frame.contains( ev.target ) ) finish( null );
			};

			// the button must not take the focus away from the input
			btn.addEventListener( 'mousedown', ev => ev.preventDefault() );
			btn.addEventListener( 'click', () => {
				vec = !vec;
				syncBtn();
				input.focus();
			});

			input.addEventListener( 'keydown', ev => {
				if ( ev.key === 'Enter' ) {
					ev.preventDefault();
					finish( [ input.value, vec ] );
				} else if ( ev.key === 'Escape' ) {
					ev.preventDefault();
					finish( null );
				}
				ev.stopPropagation();
			});

			document.addEventListener( 'pointerdown', onOutside, true );

			this._session = { frame, cancel: () => finish( null ) };

			input.focus();
			input.select();
		});
	}

	// cancels a currently open frame (its Promise resolves to null)
	close () {
		this._session?.cancel();
	}

	_toClientPos ( pos ) {
		const stage = this.opts.stage;
		if ( !stage ) return { x: pos.x, y: pos.y };
		const rect = stage.container().getBoundingClientRect();
		const sx = stage.width() ? rect.width / stage.width() : 1;
		const sy = stage.height() ? rect.height / stage.height() : 1;
		return { x: rect.left + pos.x * sx, y: rect.top + pos.y * sy };
	}

	_injectStyle () {
		if ( document.getElementById( STYLE_ID ) ) return;
		const style = document.createElement( 'style' );
		style.id = STYLE_ID;
		style.textContent = CSS;
		document.head.appendChild( style );
	}
}
