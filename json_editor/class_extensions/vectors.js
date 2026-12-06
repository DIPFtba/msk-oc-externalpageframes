import { mergeDeep } from '../../libs/common';
import { iconBar } from '../../libs/iconBar';

import Konva from 'konva/lib/Core'
import { Line } from 'konva/lib/shapes/Line'
import { Arrow } from 'konva/lib/shapes/Arrow'
import { Circle } from 'konva/lib/shapes/Circle'
import { Text } from 'konva/lib/shapes/Text'

const num = ( v, def ) => v === undefined || v === null || v === '' ? def : +v;

import icon_ib_pencil from '../../libs/img/ib_pencil.svg';
import icon_ib_move from '../../libs/img/ib_move.svg';
import icon_ib_text from '../../libs/img/ib_text.svg';
import icon_ib_vector_off from '../../libs/img/ib_vector_off.svg';
import icon_ib_trash from '../../libs/img/ib_trash.svg';
import icon_ib_undo from '../../libs/img/ib_undo.svg';
import icon_ib_redo from '../../libs/img/ib_redo.svg';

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

class vector {
	#from;
	#to;
	#layer;
	#text = '';
	#textVPos = 0.5;
	#textDiff = 5;

	#styles = {
		// normal ist immer default, alle anderen sind nur abweichungen
		from: {
			normal: {
				stroke: 'black',
				fill: 'black',
				radius: 5,
				hitStrokeWidth: 8,
				// sichtbar/nicht sichtbar wird durch opacity geregelt. visibility=false/true wird bei arrow und to verwendet
				opacity: 0,
			},
			hover: {
				stroke: 'blue',
				fill: 'blue',
				opacity: 1,
			},
		},
		arrow: {
			normal: {
				stroke: 'black',
				fill: 'black',
				strokeWidth: 1,
				pointerWidth: 5,
				pointerLength: 10,
			},
			hover: {
				stroke: 'blue',
				fill: 'blue',
			},
		},
		to: {
			normal: {
				stroke: 'black',
				fill: 'black',
				radius: 5,
				hitStrokeWidth: 8,
				opacity: 0,
			},
			hover: {
				stroke: 'blue',
				fill: 'blue',
				hitStrokeWidth: 8,
				opacity: 1,
			},
		},
		text: {
			normal: {
				fontSize: 20,
				color: 'black',
			},
			hover: {
				color: 'blue',
			}
		},
		textArrow: {
			normal: {
				strokeWidth: 1,
				pointerWidth: 3,
				pointerLength: 5,
				color: 'black',
			},
			hover: {
				color: 'blue',
			}
		}
	};
	#radius;
	#styleNameArrow = 'normal';	// um nachträglich kText und kTextArrow anlegen zu können
	#evHandler = null; 	// um nachträglich kText und kTextArrow anlegen zu können

	#isArrow = false;	// Vektor ist Arrow, sonst nur Punkt
	#kArrow = null;	// Konva-Vektorpfeil
	#kFrom = null; 	// Konva-Punkt From
	#kTo = null; 	// Konva-Punkt To

	#kText = null; 	// Konva-Text, wird nur angelegt, wenn benötigt
	#kTextArrow = null; 	// Konva-Text-Pfeil, wird nur angelegt, wenn benötigt

	#textHasArrow = false;
	#arrowPad = 1;
	#textArrowHeight;

	constructor (layer, from, to, styles={} ) {
		if ( !layer ) {
			throw new Error("Vector: Layer is required");
		}
		this.#layer = layer;
		this.#from = from;
		this.#to = to;

		// styles jeweils mit "normal" mergen
		Object.keys(styles).forEach(obj => {
			Object.keys( this.#styles[obj] ).forEach(state => {
				const st = deepMerge( {}, this.#styles[obj]?.normal );
				if ( state!=='normal' ) {
					st = deepMerge( st, this.#styles[obj]?.[state] );
				}
				if ( styles[obj]?.[state] ) {
					st = deepMerge( st, styles[obj]?.[state] );
				}
				this.#styles[obj][state] = st;
			});
		});
		const st = this.#styles.textArrow.normal;
		this.#textArrowHeight = this.#arrowPad + st.pointerWidth;
		this.#radius = this.#styles.from.normal.radius;

		this.createKObj();
		this.blendKs();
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

	blendKs () {
		const hasFrom = this.#from && this.#from.x !== undefined && this.#from.y !== undefined;
		const hasTo = this.#to && this.#to.x !== undefined && this.#to.y !== undefined;
		const toDiffers = hasFrom && hasTo && ( Math.abs(this.#from.x - this.#to.x) > this.#radius || Math.abs(this.#from.y - this.#to.y) > this.#radius );

		// War bisher nur Punkt?
		if ( toDiffers ) {
			if ( !this.#isArrow ) {
				this.#kArrow.visible( true );
				this.#kTo.visible( true );
				this.#isArrow = true;
			}
			const fl = !!this.#text;
			if ( this.#kText ) {
				this.#kText.visible( fl );
			}
			if ( this.#kTextArrow ) {
				this.#kTextArrow.visible( fl && this.#textHasArrow );
			}
			return;
		}

		// War bisher Arrow, jetzt nicht mehr?
		if ( this.#isArrow ) {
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
		if ( this.#kFrom.visible() != hasFrom ) {
			this.#kFrom.visible(hasFrom);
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

	setEvCallback ( objName, callback=null ) {
		this.#evHandler = callback;
		const objNameSent = objName==='textArrow' ? 'text' : objName;
		const evCb = ev => callback( ev, objNameSent );
		const events = 'mouseenter mouseleave mousedown mouseup mousemove click touchstart touchend touchmove tap';

		const obj = this.getObj(objName);
		if ( obj ) {
			obj.off();
			if ( callback ) {
				obj.on( events, evCb);
			}
		}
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

	get from () {
		return this.#from;
	}
	get to () {
		return this.#isArrow ? this.#to : this.#from;
	}

	setStyle ( name, which ) {
		if ( this.#styles[name]?.[which] ) {
			this.getObj(name).setAttrs( this.#styles[name][which] );

			if ( name === 'arrow' ) {
				this.#styleNameArrow = which;
				if ( this.#kText ) {
					this.#kText.setAttrs( this.#styles.text?.[which] || {} );
				}
				if ( this.#kTextArrow ) {
					this.#kTextArrow.setAttrs( this.#styles.textArrow?.[which] || {} );
				}
			}
		}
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
					...this.#styles.text?.[ this.#styleNameArrow ],
				});
				this.reposText();
				this.#layer.add(this.#kText);
				this.setEvCallback('text', this.#evHandler);
			}
		} else {
			this.#kText.visible(!!value);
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
					...this.#styles.textArrow?.[ this.#styleNameArrow ],
				});
				this.reposText();
				this.#layer.add(this.#kTextArrow);
				this.setEvCallback('textArrow', this.#evHandler);
			}
		} else {
			this.#kTextArrow.visible(!!value);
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

			let ox = ( to.y > from.y ) ? 1 : ( to.y < from.y ) ? 0 : 0.5;
			let oy = ( to.x > from.x ) ? 1 : ( to.x < from.x ) ? 0 : 0.5;
			if ( Math.sign(this.#textDiff) < 0 ) {
				ox = 1 - ox;
				oy = 1 - oy;
			}
			const width = this.#kText.width();
			const xBeg = tpos.x - ox*width;
			const height = this.#kText.height();
			const oyHeight = oy*height;
			this.#kText.position({
				x: xBeg,
				y: tpos.y + oyHeight + ( this.#textHasArrow ? this.#textArrowHeight : 0 ),
			});

			if ( this.#kTextArrow ) {
				const y = tpos.y - oyHeight + this.#styles.textArrow?.[ this.#styleNameArrow ]?.pointerWidth/2;
				this.#kTextArrow.points([ xBeg, y, xBeg+width, y ]);
			}
		}
	}

	set textPos( pos ) {
		[ this.#textVPos, this.#textDiff ] = getClampedACFromPoint( this.#from, this.#to, pos );
		this.reposText();
	}
}

//////////////////////////////////////////////////////////////////////////////

export class vectorsFromSchema {

	constructor ( base, opts = {}, addMods={} ) {

		base.incInitCnt();

		const iconFramePadding = Math.floor(opts.iconSize / 12);
		const iconFrameWidth = 1;
		this.opts = {
			iconBar: {

				y: num( opts.iconBarY, 10 ),
				x: 0,
				width: opts.iconSize - 2*( iconFramePadding + iconFrameWidth ),
				height: opts.iconSize - 2*( iconFramePadding + iconFrameWidth ),
				frameWidth: iconFrameWidth,
				framePadding: iconFramePadding,

				spacing: 0,

				icons: [
					{
						src: icon_ib_pencil,
						tooltipText: 'Vektoren zeichnen',
						on: this.setMode.bind( this, 'pencil' ),
						off: this.setMode.bind( this, 'none' ),
					},
					{
						src: icon_ib_move,
						tooltipText: 'Vektoren verschieben',
						on: this.setMode.bind( this, 'move' ),
						off: this.setMode.bind( this, 'none' ),
					},
					{
						src: icon_ib_text,
						tooltipText: 'Beschriftung hinzufügen',
						on: this.setMode.bind( this, 'text' ),
						off: this.setMode.bind( this, 'none' ),
					},
					{
						src: icon_ib_vector_off,
						tooltipText: 'Einzelne Vektoren löschen',
						on: this.setMode.bind( this, 'delete' ),
						off: this.setMode.bind( this, 'none' ),
					},
					{
						extraSpace: Math.floor( opts.iconSize/3 ),
					},
					{
						src: icon_ib_trash,
						tooltipText: 'Alle Vektoren löschen',
						on: () => {
							this.clearAll();
							this.iconBar.activate(0);
						},
					},
					{
						extraSpace: Math.floor( opts.iconSize/3 ),
					},
					{
						src: icon_ib_undo,
						tooltipText: 'Aktion rückgängig',
						on: () => {
							this.undo(),
							this.iconBar.activate(0);
						},
					},
					{
						src: icon_ib_redo,
						tooltipText: 'Aktion wiederholen',
						on: () => {
							this.redo(),
							this.iconBar.activate(0);
						},
					},
				],
			},

			mode: 'none',
		};

		this.base = base;
		this.stage = base.stage;

		if ( opts.width <= 0 ) {
			opts.width += base.width;
		}
		if ( opts.height <= 0 ) {
			opts.height += base.height;
		}
		mergeDeep( this.opts, opts );

		// Wenn kein Snap: nichts berechnen
		if ( !opts.snap || !opts.snapTo || !opts.snapDiff ) {
			this.snapGrid = (p) => p;
		}

		// freier Platz: Icon Bar (Größe + Abstand, links oder rechts), links neben und unter dem Diagramm
		const free = ( v, size ) => v > 0 && v < size ? v : 0;
		const iconSpace = ( opts.iconSize ?? 0 ) + ( opts.iconBarSpace ?? 0 );
		const iconLeft = opts.iconBarPos === 'right' ? 0 : iconSpace;
		const iconRight = opts.iconBarPos === 'right' ? iconSpace : 0;
		this.xOff = iconLeft + free( num( opts.xAxis.spaceLeft ), opts.width );
		this.yOff = free( num( opts.yAxis.spaceBottom ), opts.height );
		this.plotWidth = Math.max( 1, opts.width - this.xOff - iconRight );
		this.plotHeight = Math.max( 1, opts.height - this.yOff );

		this.xfr = opts.xAxis.valFrom;
		this.xto = opts.xAxis.valTo;
		this.xd = this.xto - this.xfr;
		this.yfr = opts.yAxis.valFrom;
		this.yto = opts.yAxis.valTo;
		this.yd = this.yto - this.yfr;

		// gleiche Skalierung: kleinere Pixelzahl pro Einheit für beide Achsen, Breite wird ggf. nicht ausgeschöpft
		if ( opts.equalScale ) {
			const unit = Math.min( this.plotWidth / this.xd, this.plotHeight / this.yd );
			this.plotWidth = unit * this.xd;
			this.plotHeight = unit * this.yd;
		}

		// rechts: Icon Bar direkt hinter dem Diagramm, mit Abstand
		if ( opts.iconBarPos === 'right' ) {
			this.opts.iconBar.x = this.xOff + this.plotWidth + ( opts.iconBarSpace ?? 0 );
		}

		//////////

		this.layer = new Konva.Layer();
		this.stage.add(this.layer);

		this.initScene();

		new vector( this.layer, {x:1,y:2}, {x:3,y:8} );

		this.allVects = [];
		this.vectCreating = null;	// Das vector Objekt bei "Creating"
		this.vectMoving = null;	// Das vector Objekt bei "Moving"
		this.vectMovingPoint = null;	// Der Punkt from|to des Vektors bei "Moving"-nur-Punkt

		if ( this.iconBar ) {
			this.iconBar.activate(0);
		}

		base.decInitCnt();
	}

	///////////////////////////////////

	val2x ( val ) {
		return this.xOff + (val - this.xfr) / this.xd * this.plotWidth;
	}
	x2val ( x ) {
		return (x - this.xOff) / this.plotWidth * this.xd + this.xfr;
	}
	val2y ( val ) {
		return this.opts.height - this.yOff - (val - this.yfr) / this.yd * this.plotHeight;
	}
	y2val ( y ) {
		return (this.opts.height - this.yOff - y) / this.plotHeight * this.yd + this.yfr;
	}
	val2pos ( valxy ) {
		return valxy.x>=this.xfr && valxy.x<=this.xto && valxy.y>=this.yfr && valxy.y<=this.yto ?
			{ x: this.val2x( valxy.x ), y: this.val2y( valxy.y ) } : null;
	}
	pos2val ( pos ) {
		const valxy = { x: this.x2val( pos.x ), y: this.y2val( pos.y ) };
		return valxy.x>=this.xfr && valxy.x<=this.xto && valxy.y>=this.yfr && valxy.y<=this.yto ?
			valxy : null;
	}
	snapGrid( val ) {
		const snapTo = this.opts.snapTo;
		const snapDiff = this.opts.snapDiff;
		const snap = value => {
			const nearest = Math.round( value / snapTo ) * snapTo;
			return Math.abs( value - nearest ) < snapDiff ? nearest : value;
		};
		return { x: snap( val.x ), y: snap( val.y ) };
	}
	snapGridPos ( pos ) {
		const val = this.pos2val( pos );
		return val!==null ? this.snapGrid( val ) : null;
	}

	initScene () {
		this.drawGrid();

		const zeroX = this.drawAxis( this.opts.xAxis, true );
		const zeroY = this.drawAxis( this.opts.yAxis, false );

		// "0" nur einmal, unter dem Ursprung; nur wenn die Y-Achse ins Negative reicht, links daneben
		const zero = zeroX ?? zeroY;
		if ( zero ) {
			const kText = new Konva.Text({
				text: zero.text,
				fontSize: zero.fontSize,
			});
			const yBelowX = this.opts.yAxis.valFrom < 0;
			kText.x( this.val2x( 0 ) - ( yBelowX ? zero.dist : 0 ) );
			kText.y( this.val2y( 0 ) + zero.dist );
			kText.offsetX( yBelowX ? kText.width() : kText.width() / 2 );
			this.layer.add( kText );
		}

		this.layer.batchDraw();

		this.iconBar = new iconBar( this.stage, this.opts.iconBar );
	}

	// Werte der Ticks einer Achse, optional mit abweichendem Bereich
	tickValues ( ax, from, to ) {
		const ticks = ax.ticks;
		if ( !( ticks?.vals > 0 ) ) {
			return [];
		}
		const min = num( from, num( ticks.min, ax.valFrom ) );
		const max = num( to, num( ticks.max, ax.valTo ) );
		const vals = [];
		for ( let i = Math.ceil( min / ticks.vals - 1e-8 ); i * ticks.vals <= max + 1e-8; i++ ) {
			vals.push( i * ticks.vals );
		}
		return vals;
	}

	// Grid zwischen valFrom und valTo, Schrittweite der Achsen-Ticks: Linien (L) oder Punkte (P).
	// Linien auf den Achsen werden weggelassen.
	drawGrid () {
		const grid = this.opts.Grid;
		if ( !grid?.type || !( grid.strokeWidth > 0 ) ) {
			return;
		}
		const { stroke, strokeWidth } = grid;
		const { xAxis, yAxis } = this.opts;
		const xFrom = num( grid.valFrom, xAxis.valFrom ), xTo = num( grid.valTo, xAxis.valTo );
		const yFrom = num( grid.valFrom, yAxis.valFrom ), yTo = num( grid.valTo, yAxis.valTo );
		const notZero = v => Math.abs( v ) > 1e-8;
		const xs = this.tickValues( xAxis, xFrom, xTo ).filter( notZero ).map( v => this.val2x( v ) );
		const ys = this.tickValues( yAxis, yFrom, yTo ).filter( notZero ).map( v => this.val2y( v ) );

		if ( grid.type === 'L' ) {
			xs.forEach( x => this.layer.add( new Konva.Line({
				points: [ x, this.val2y( yFrom ), x, this.val2y( yTo ) ], stroke, strokeWidth,
			}) ) );
			ys.forEach( y => this.layer.add( new Konva.Line({
				points: [ this.val2x( xFrom ), y, this.val2x( xTo ), y ], stroke, strokeWidth,
			}) ) );
		} else {
			xs.forEach( x => ys.forEach( y => this.layer.add( new Konva.Circle({
				x, y, radius: strokeWidth, fill: stroke,
			}) ) ) );
		}
	}

	// horizontal: X-Achse (von links nach rechts), sonst Y-Achse (von unten nach oben)
	// Rückgabe: Beschriftung bei 0 (wird von initScene einmalig am Ursprung geschrieben)
	drawAxis ( ax, horizontal ) {
		const pos = horizontal ? this.val2y( 0 ) : this.val2x( 0 );
		const along = v => horizontal ? this.val2x( v ) : this.val2y( v );
		const pt = ( a, p ) => horizontal ? [ a, p ] : [ p, a ];
		const stroke = ax.stroke;
		const strokeWidth = ax.strokeWidth;

		// Achse
		if ( strokeWidth > 0 ) {
			// Achse beginnt beim eigenen Startwert, nicht am Rand (Platz links/unten bleibt frei)
			const points = [
				...pt( along( ax.valFrom ), pos ),
				...pt( along( ax.valTo ), pos ),
			];
			if ( ax.arrow ) {
				this.layer.add( new Konva.Arrow({ points, stroke, strokeWidth, ...ax.arrow }) );
			} else {
				this.layer.add( new Konva.Line({ points, stroke, strokeWidth }) );
			}
		}

		// Ticks
		const ticks = ax.ticks?.vals > 0 ? ax.ticks : null;
		const tickMin = ticks ? num( ticks.min, ax.valFrom ) : ax.valFrom;
		const tickMax = ticks ? num( ticks.max, ax.valTo ) : ax.valTo;
		const hHeight = ticks ? ticks.height / 2 : 0;
		// Tick bei 0 nur, wenn die andere Achse nicht ins Negative reicht (sonst läge er auf ihr)
		const otherAx = horizontal ? this.opts.yAxis : this.opts.xAxis;
		for ( const v of this.tickValues( ax ) ) {
			if ( Math.abs( v ) > 1e-8 || otherAx.valFrom >= 0 ) {
				const a = along( v );
				this.layer.add( new Konva.Line({
					points: [ ...pt( a, pos - hHeight ), ...pt( a, pos + hHeight ) ],
					stroke,
					strokeWidth: ticks.strokeWidth,
				}) );
			}
		}

		// Beschriftungen
		const lbl = ax.labels;
		let zero;
		if ( lbl ) {
			const labelDist = Math.max( hHeight, lbl.labelY ?? 5 ) + 5;
			const fontSize = lbl.labelSize ?? 20;
			const writeLabel = v => {
				const [ val, text = val ] = Array.isArray(v) ? v : [ v ];
				if ( fontSize <= 0 || `${text}`.length === 0 ) {
					return;
				}
				if ( Math.abs( val ) < 1e-8 ) {
					zero ??= { text: `${text}`, fontSize, dist: labelDist };
					return;
				}
				const kText = new Konva.Text({
					text: `${text}`,
					fontSize,
				});
				if ( horizontal ) {
					// unter der Achse, zentriert
					kText.x( along( val ) );
					kText.y( pos + labelDist );
					kText.offsetX( kText.width() / 2 );
				} else {
					// links der Achse, rechtsbündig und vertikal zentriert
					kText.x( pos - labelDist );
					kText.y( along( val ) );
					kText.offsetX( kText.width() );
					kText.offsetY( kText.height() / 2 );
				}
				this.layer.add( kText );
			};

			lbl.labels?.forEach( writeLabel );
			if ( lbl.labelsEvery > 0 ) {
				const min = num( lbl.labelsMin, tickMin );
				const max = num( lbl.labelsMax, tickMax );
				for ( let i = Math.ceil( min / lbl.labelsEvery - 1e-8 ); i * lbl.labelsEvery <= max + 1e-8; i++ ) {
					writeLabel( i * lbl.labelsEvery );
				}
			}
		}

		return zero;
	}

	initInteractivity () {
	}

	///////////////////////////////////

	setMode ( mode ) {
		if ( mode!== 'none' && this.opts.readonly ) {
			return;
		}
		this.base.postLog( 'mode', { mode } );
		registerLog( 'mode',
			'Ein Modus wurde gewählt', {
				mode: 'Gewählter Modus none|pencil|move|text|del',
		});
	}

	clearAll () {
		let dialog = document.getElementById( 'clearAllDialog' );
		if ( !dialog ) {
			dialog = document.createElement( 'dialog' );
			dialog.id = 'clearAllDialog';
			dialog.innerHTML = '<p style="margin:20px">Sollen wirklich alle Vektoren und Beschriftungen gelöscht werden?</p>'+
				'<div style="display: flex; justify-content: space-evenly;">'+
					'<button type="button" data-result="yes" style="padding: 0px 10px">Ja</button>'+
					'<button type="button" data-result="no" style="padding: 0px 10px">Nein</button>'+
				'</div>';
			dialog.querySelectorAll( 'button' ).forEach( button => {
				button.addEventListener( 'click', () => dialog.close( button.dataset.result ) );
			} );
			dialog.addEventListener( 'close', () => {
				dialog.remove();
				if ( dialog.returnValue !== 'yes' ) {
					this.base.postLog( 'clearAllCancel', {} );
					registerLog( 'clearAllCancel', 'Dialog abgebrochen, keine Elemente wurden gelöscht' );
					return;
				}

				this.base.postLog( 'clearAll', {} );
				registerLog( 'clearAll', 'Dialog bestätigt, alle Elemente wurden gelöscht' );
			} );
			document.body.append( dialog );
		}
		this.base.postLog( 'clearAllDlg', {} );
		registerLog( 'clearAllDlg', 'Dialog "Alle Elemente löschen?" eingeblendet' );
		dialog.showModal();
	}

	undo () {
		this.base.postLog( 'undo', {} );
		registerLog( 'undo', 'Die letzte Aktion wurde rückgängig gemacht' );
	}

	redo () {
		this.base.postLog( 'redo', {} );
		registerLog( 'redo', 'Die letzte Aktion wurde wiederhergestellt' );
	}

	///////////////////////////////////

	getDefaultChangeState () {
		return false;
	}

	getState () {
		return {
		};
	}

	setState ( state ) {
	}

}