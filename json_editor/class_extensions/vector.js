import Konva from 'konva/lib/Core'
import { Arrow } from 'konva/lib/shapes/Arrow'
import { Circle } from 'konva/lib/shapes/Circle'
import { Text } from 'konva/lib/shapes/Text'

//////////////////////////////////////////////////////////////////////////////

const targetPerpLeftFromTo = (from, to, a, c) => {
	const fx = from.x;
	const fy = from.y;
	const dx = to.x - fx;
	const dy = to.y - fy;
	const len = Math.sqrt(dx * dx + dy * dy);
	if (len === 0) {
		return {
			x: fx + a * dx,
			y: fy + a * dy
		};
	}

	const k = c / len;
	return {
		x: fx + a * dx + dy * k,
		y: fy + a * dy - dx * k,
	};
}

const getClampedACFromPoint = (from, to, p) => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lenSq = dx * dx + dy * dy;

  // Falls Start- und Endpunkt identisch sind
  if (lenSq === 0) {
	return [ 0, 0 ];
  }

  const px = p.x - from.x;
  const py = p.y - from.y;

  // 1. a berechnen und auf [0, 1] begrenzen
  let a = (px * dx + py * dy) / lenSq;
  if (a < 0) a = 0;
  else if (a > 1) a = 1;

  // 2. c berechnen (senkrecht links) und auf [-20, 20] begrenzen
  const len = Math.sqrt(lenSq);
  let c = (px * dy - py * dx) / len;
  if (c < -20) c = -20;
  else if (c > 20) c = 20;

  return [ a, c ];
}

//////////////////////////////////////////////////////////////////////////////

export class vector {
	#from;
	#to;
	#layer;
	#text = '';
	#textVPos = 0.5;
	#textDiff = 5;
	#visible = true;

	// format: {
	//   element( from|arrow|to|text|textArrow ): {
	//     normal: { ... },
	//     hover: { ... },
	//     create: { ... },
	//     move: { ... },
	//     delete: { ... }
	//   }
	// }
	// Wir zentral verwaltet und dem constructor übergeben, damit nicht jeder "vector" Kopien anlegt
	#styles;

	#radius;
	#styleNameText = 'normal';	// um nachträglich kText und kTextArrow anlegen zu können
	#evHandlerText = {}; 	// um nachträglich kText und kTextArrow anlegen zu können

	#isArrow = false;	// Vektor ist Arrow, sonst nur Punkt
	#kArrow = null;	// Konva-Vektorpfeil
	#kFrom = null; 	// Konva-Punkt From
	#kTo = null; 	// Konva-Punkt To

	#kText = null; 	// Konva-Text, wird nur angelegt, wenn benötigt
	#kTextArrow = null; 	// Konva-Text-Pfeil, wird nur angelegt, wenn benötigt

	#textHasArrow = false;
	#arrowPad = 1;
	#textArrowHeight;

	constructor (layer, stylesObj, from, to={ x:undefined, y:undefined } ) {
		if ( !layer ) {
			throw new Error("Vector: Layer is required");
		}
		this.#layer = layer;
		this.#styles = stylesObj;
		this.#from = from;
		this.#to = to;

		const st = this.#styles.textArrow.normal;
		this.#textArrowHeight = this.#arrowPad + st.pointerWidth;
		this.#radius = this.#styles.from.normal.radius;

		this.createKObj();
		this.blendKs();

		this.#layer.draw();
	}

	destroy () {
		this.#kFrom.destroy();
		this.#kArrow.destroy();
		this.#kTo.destroy();
		this.destroyText();
	}

	createKObj () {
		this.#kArrow = new Konva.Arrow({
			points: [ this.#from.x, this.#from.y, this.#to.x, this.#to.y ],
			...this.#styles.arrow.normal,
			visible: false,
		});
		this.#layer.add(this.#kArrow);

		this.#kFrom = new Konva.Circle({
			x: this.#from.x,
			y: this.#from.y,
			...this.#styles.from.normal,
			visible: false,
		});
		this.#layer.add(this.#kFrom);

		this.#kTo = new Konva.Circle({
			x: this.#to.x,
			y: this.#to.y,
			...this.#styles.to.normal,
			visible: false,
		});
		this.#layer.add(this.#kTo);
	}

	blendKs ( setVisibleState=false ) {
		const hasFrom = this.#from && this.#from.x !== undefined && this.#from.y !== undefined;
		const hasTo = this.#to && this.#to.x !== undefined && this.#to.y !== undefined;
		const toDiffers = hasFrom && hasTo && ( Math.abs(this.#from.x - this.#to.x) > this.#radius || Math.abs(this.#from.y - this.#to.y) > this.#radius );

		// War bisher nur Punkt?
		if ( toDiffers ) {
			if ( !this.#isArrow || setVisibleState ) {
				this.#kArrow.visible( this.#visible );
				this.#kTo.visible( this.#visible );
				this.#isArrow = true;
			}
			const fl = !!this.#text && this.#visible;
			if ( this.#kText ) {
				this.#kText.visible( fl );
			}
			if ( this.#kTextArrow ) {
				this.#kTextArrow.visible( fl && this.#textHasArrow );
			}
			return;
		}

		// War bisher Arrow, jetzt nicht mehr?
		if ( this.#isArrow || setVisibleState ) {
			this.#kArrow.visible( false );
			this.#kTo.visible( false );
			this.#isArrow = false;

			if ( this.#kText ) {
				this.#kText.visible( false );
			}
			if ( this.#kTextArrow ) {
				this.#kTextArrow.visible( false );
			}
		}

		// Punkt zeichnen?
		if ( this.#kFrom.visible() != hasFrom || setVisibleState ) {
			this.#kFrom.visible( hasFrom && this.#visible );
		}
	}

	getObj (name) {
		switch ( name ) {
			case 'from': return this.#kFrom;
			case 'to': return this.#kTo;
			case 'arrow': return this.#kArrow;
			case 'text': return this.#kText;
			case 'textArrow': return this.#kTextArrow;
		}
	}

	setEvCallback ( objName, callback=null, events = 'mouseenter mouseleave mousedown mouseup mousemove click touchstart touchend touchmove tap' ) {
		const objNameSent = objName==='textArrow' ? 'text' : objName;
		const evCb = ev => callback( ev, this, objNameSent );

		const obj = this.getObj(objName);
		if ( obj ) {
			obj.off( events );
			if ( callback ) {
				obj.on( events, evCb );
			}
		}

		if ( objName === 'text' ) {
			this.#evHandlerText[events] = callback;
			this.setEvCallback( 'textArrow', callback, events );
		}
	}
	setEvTextHandler () {
		Object.keys( this.#evHandlerText ).forEach( events => {
			this.setEvCallback( 'text', this.#evHandlerText[events], events );
			this.setEvCallback( 'textArrow', this.#evHandlerText[events], events );
		});
	}

	toFront () {
		this.#kArrow.moveToTop();
		this.#kFrom.moveToTop();
		this.#kTo.moveToTop();
		if ( this.#kText ) {
			this.#kText.moveToTop();
		}
		if ( this.#kTextArrow ) {
			this.#kTextArrow.moveToTop();
		}
	}

	repos () {
		this.#kFrom.x(this.#from.x);
		this.#kFrom.y(this.#from.y);

		this.#kArrow.points([ this.#from.x, this.#from.y, this.#to.x, this.#to.y ]);

		this.#kTo.x(this.#to.x);
		this.#kTo.y(this.#to.y);

		this.blendKs();

		if ( this.#kText ) {
			this.reposText();
		}
	}

	set from ( value ) {
		this.#from = value;
		this.repos();
	}
	set to ( value ) {
		this.#to = value;
		this.repos();
	}
	pos( { from, to } ) {
		this.#from = from;
		this.#to = to;
		this.repos();
	}

	get from () {
		return this.#from;
	}
	get to () {
		return this.#isArrow ? this.#to : this.#from;
	}

	setStyle ( name, which ) {
		if ( this.#styles[name]?.[which] ) {
			this.getObj(name)?.setAttrs( this.#styles[name][which] );

			if ( name === 'text' ) {
				this.#styleNameText = which;
				if ( this.#kTextArrow ) {
					this.#kTextArrow.setAttrs( this.#styles.textArrow?.[which] || {} );
				}
			}
		}
	}

	set visible ( value ) {
		this.#visible = !!value;
		this.blendKs(true);
	}
	get visible () {
		return this.#visible;
	}

	///////////////////////////////////

	destroyText () {
		if ( this.#kText ) {
			this.#kText.destroy();
			this.#kText = null;
		}
		if ( this.#kTextArrow ) {
			this.#kTextArrow.destroy();
			this.#kTextArrow = null;
		}
	}

	labelHeight () {
		if ( this.#text ) {
			return this.#kText.height() + ( this.#textHasArrow ? this.#textArrowHeight : 0 );
		}
		return 0;
	}
	labelWidth () {
		return this.#text ? this.#kText.width() : 0;
	}

	set text ( value ) {
		this.#text = value;
		if ( !this.#kText ) {
			if ( value ) {
				this.#kText = new Konva.Text({
					text: this.#text,
					visible: this.#visible,
					...this.#styles.text?.[ this.#styleNameText ],
				});
				this.reposText();
				this.#layer.add(this.#kText);
				this.setEvTextHandler();
			}
		} else {
			this.#kText.visible( !!value && this.#visible );
			this.#kText.text( value );
			this.reposText();
		}
	}
	get text () {
		return this.#text;
	}

	set textArrow ( value ) {
		this.#textHasArrow = !!value;
		if ( !this.#kTextArrow ) {
			if ( value ) {
				this.#kTextArrow = new Konva.Arrow({
					visible: this.#visible,
					...this.#styles.textArrow?.[ this.#styleNameText ],
				});
				this.reposText();
				this.#layer.add(this.#kTextArrow);
				this.setEvTextHandler();
			}
		} else {
			this.#kTextArrow.visible( !!value && this.#visible );
			this.#textHasArrow = !!value;
			this.reposText();
		}
	}
	get textArrow () {
		return this.#textHasArrow;
	}

	reposText () {
		if ( this.#kText ) {
			const from = this.#from;
			const to = this.#to;
			const tpos = targetPerpLeftFromTo( from, to, this.#textVPos, this.#textDiff );
// this.#layer.add(new Konva.Circle({
// 	x: tpos.x,
// 	y: tpos.y,
// 	radius: 2,
// 	fill: 'red',
// }))
			let ox = ( to.y < from.y ) ? 1 : ( to.y > from.y ) ? 0 : 0.5;
			let oy = ( to.x > from.x ) ? 1 : ( to.x < from.x ) ? 0 : 0.5;
			if ( Math.sign(this.#textDiff) < 0 ) {
				ox = 1 - ox;
				oy = 1 - oy;
			}
			const width = this.labelWidth();
			const xBeg = tpos.x - ox*width;
			const height = this.labelHeight();
			const oyHeight = oy*height;
// this.#layer.add(new Konva.Rect({
// 	x: tpos.x-width,
// 	y: tpos.y-height,
// 	width,
// 	height,
// 	stroke: 'red',
// 	strokeWidth: 1,
// }));
			const textPos = {
				x: xBeg,
				y: tpos.y - oyHeight + ( this.#textHasArrow ? this.#textArrowHeight : 0 ),
			};
			this.#kText.position( textPos );

			if ( this.#kTextArrow ) {
				const st = this.#styles.textArrow?.[ this.#styleNameText ];
				const y = tpos.y - oyHeight + st?.pointerWidth/2 + this.#arrowPad;
				this.#kTextArrow.points([ xBeg, y, xBeg+width, y ]);
			}

			return textPos;
		} else {
			return null;
		}
	}

	set textPos( pos ) {
		[ this.#textVPos, this.#textDiff ] = getClampedACFromPoint( this.#from, this.#to, pos );
		this.reposText();
	}
	get textPos() {
		return this.reposText();
	}
}
