import { vector } from './vector';

import { mergeDeep, getPosOfEvent } from '../../libs/common';
import { iconBar } from '../../libs/iconBar';

import { vectorTextInput } from '../../libs/vectorTextInput';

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

const samePoint = (a,b) => a?.x === b?.x && a?.y === b?.y;
const sameVect = (a,b) => samePoint(a?.from, b?.from) && samePoint(a?.to, b?.to);

const vectDiff = (a,b) => ({
	x: a.x - b.x,
	y: a.y - b.y,
});

async function showDialog(html) {
	return new Promise((resolve) => {
		const dialog = document.createElement('dialog');
		dialog.innerHTML =
			`<p style="margin-bottom:15px">${html}</p>` +
			'<div style="display: flex; justify-content: space-evenly;">' +
				'<button type="button" data-result="yes" style="padding: 0px 10px">Ja</button>' +
				'<button type="button" data-result="no" style="padding: 0px 10px">Nein</button>' +
			'</div>';

		dialog.querySelectorAll('button').forEach((button) => {
			button.addEventListener('click', () => {
				dialog.close(button.dataset.result);
			});
		});

		dialog.addEventListener('close', () => {
			const cancelled = dialog.returnValue === 'yes';
			dialog.remove();
			resolve(cancelled);
		});

		document.body.append(dialog);
		dialog.showModal();
	});
}


const stylesObj = {
	from: {
		normal: {
			stroke: 'black',
			radius: 3,
			hitStrokeWidth: 8,
			// sichtbar/nicht sichtbar wird durch opacity geregelt. visibility=false/true wird bei arrow und to verwendet
			opacity: 0,
		},
		hover: {
			stroke: '#e6c000',
			opacity: 1,
		},
	},
	arrow: {
		normal: {
			stroke: 'black',
			strokeWidth: 1,
			pointerWidth: 5,
			pointerLength: 10,
			hitStrokeWidth: 10,
		},
		hover: {
			stroke: '#e6c000',
		},
	},

	to: {
		normal: {
			stroke: 'black',
			radius: 3,
			hitStrokeWidth: 8,
			opacity: 0,
		},
		hover: {
			stroke: '#e6c000',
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
			color: '#e6c000',
		}
	},
	textArrow: {
		normal: {
			strokeWidth: 1,
			pointerWidth: 3,
			pointerLength: 5,
			stroke: 'black',
		},
		hover: {
			stroke: '#e6c000',
		}
	}
};

// styles kommt aus dem Schema als styles[state][element]
function stylesSetDefaults(styles = {}) {
	// normal ist immer default, hover hat nur Abweichungen zu normal,
	// create, move und delete haben nur abweichungen zu hover

	// styles jeweils mit "normal"/"hover" mergen
	Object.keys(stylesObj).forEach(element => {
		[ 'normal', 'hover', 'create', 'move', 'delete' ].forEach(state => {
			if ( !stylesObj[element][state] && !styles[state]?.[element] ) {
				return;
			}
			let st = mergeDeep( {}, stylesObj[element]?.normal );
			if ( state!=="normal" ) {
				st = mergeDeep( st, stylesObj[element]?.hover || {}, stylesObj[element]?.[state] );
			}
			if ( styles[state]?.[element] ) {
				const { opacity100, ...userStyle } = styles[state][element];
				if ( opacity100 !== undefined ) {
					userStyle.opacity = opacity100 / 100;
				}
				if ( userStyle.radius || userStyle.pointerWidth ) {
					userStyle.fill = userStyle.stroke;
				}
				st = mergeDeep( st, userStyle );
			}
			stylesObj[element][state] = st;
		});
		if ( !stylesObj[element]?.hover ) {
			stylesObj[element].hover = stylesObj[element].normal;
		}
		// create/move/delete anlegen als hover, falls keien unterschiede
		if ( !stylesObj[element]?.create ) {
			stylesObj[element].create = stylesObj[element].hover;
		}
		if ( !stylesObj[element]?.move ) {
			stylesObj[element].move = stylesObj[element].hover;
		}
		if ( !stylesObj[element]?.delete ) {
			stylesObj[element].delete = stylesObj[element].hover;
		}
	});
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

		stylesSetDefaults( opts.styles );
		delete opts.styles;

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

		// const v = new vector( this.layer, {x:this.val2x(1),y:this.val2y(2)}, {x:this.val2x(3),y:this.val2y(8)} );
		// // const v = new vector( this.layer, {x:this.val2x(2),y:this.val2y(2)}, {x:this.val2x(2),y:this.val2y(8)} );
		// // const v = new vector( this.layer, {x:this.val2x(3),y:this.val2y(2)}, {x:this.val2x(1),y:this.val2y(8)} );
		// // const v = new vector( this.layer, {x:this.val2x(3),y:this.val2y(5)}, {x:this.val2x(1),y:this.val2y(5)} );
		// // const v = new vector( this.layer, {x:this.val2x(3),y:this.val2y(8)}, {x:this.val2x(1),y:this.val2y(2)} );
		// // const v = new vector( this.layer, {x:this.val2x(2),y:this.val2y(8)}, {x:this.val2x(2),y:this.val2y(2)} );
		// // const v = new vector( this.layer, {x:this.val2x(1),y:this.val2y(8)}, {x:this.val2x(3),y:this.val2y(2)} );
		// // const v = new vector( this.layer, {x:this.val2x(1),y:this.val2y(5)}, {x:this.val2x(3),y:this.val2y(5)} );
		// v.text = 'aector';
		// v.textArrow = true;

		if ( this.iconBar ) {
			this.iconBar.activate(0);
		}

		this.initInteractivity();

		this.textInput = new vectorTextInput({ stage: this.stage });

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
	snapGridIs( val ) {
		const snapTo = this.opts.snapTo;
		const snapDiff = this.opts.snapDiff;
		const nearestX = Math.round( val.x / snapTo ) * snapTo;
		const nearestY = Math.round( val.y / snapTo ) * snapTo;
		const shouldSnap = Math.abs( val.x - nearestX ) < snapDiff && Math.abs( val.y - nearestY ) < snapDiff;
		return [{
			x: shouldSnap ? nearestX : val.x,
			y: shouldSnap ? nearestY : val.y
		}, shouldSnap ];
	}
	snapGridPosIs ( pos ) {
		const val = this.pos2val( pos );
		return val!==null ? this.snapGridIs( val ) : [ null, false ];
	}
	snapGrid( val ) {
		return this.snapGridIs( val )[0];
	}
	snapGridPos ( pos ) {
		const val = this.pos2val( pos );
		return val!==null ? this.snapGridIs( val )[0] : null;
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
				fill: zero.color,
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
					zero ??= { text: `${text}`, fontSize, dist: labelDist, color: lbl.color };
					return;
				}
				const kText = new Konva.Text({
					text: `${text}`,
					fontSize,
					fill: lbl.color,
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
		if ( this.opts.readonly ) {
			return;
		}

		this.allVects = [];
		this.vectCreating = null;	// Das vector Objekt bei "Creating"
		this.vectMoving = null;	// Das vector Objekt bei "Moving"
		this.vectMovingWhat = null;	// Der Punkt from|to des Vektors bei "Moving"-nur-Punkt, sonst arrow

		const evHover = ( ev, vector, what, hoverName='hover' ) => {
			if ( this.vectCreating || this.vectMoving ) {
				return 0;
			}
			if ( ev.type==='mouseenter' ) {
				vector.setStyle( what, hoverName );
				vector.toFront();
				// log: hover start
				return 1;
			}
			if ( ev.type==='mouseleave' ) {
				vector.setStyle( what, 'normal' );
				// log: hover end
				return 1;
			}
			return 0;
		};

		const handleMoveStart = ( ev, vector, what ) => {
			if ( ev.type==='mousedown' || ev.type==='touchstart' ) {
				if ( !this.vectMoving ) {
					const pos = getPosOfEvent( this.stage, ev );
					this.vectMoving = vector;
					this.vectMovingWhat = what;
					this.vectStartPos = what==='text' ? vector.textPos : { from: vector.from, to: vector.to };
					this.mouseStartPos = pos;
					vector.setStyle( what, 'move' );
					// log: start moving
				}
			}
		}

		const evPointMove = ( ev, vector, what ) => {
			if ( this.mode === 'move' ) {
				if ( evHover( ev, vector, what ) ) {
					return;
				}
				handleMoveStart( ev, vector, what );
				// ...
			}
		};
		const evArrowMove = ( ev, vector, what ) => {
			if ( this.mode === 'move' ) {
				const ah = evHover( ev, vector, 'arrow' );
				const th = evHover( ev, vector, 'text' );
				if ( ah || th ) {
					return;
				}
				handleMoveStart( ev, vector, what );
				// ...
			}
		};
		const evTextMove = ( ev, vector, what ) => {
			if ( this.mode === 'move' ) {
				if ( evHover( ev, vector, what ) ) {
					return;
				}
				handleMoveStart( ev, vector, what );
				// ...
			}
		};

		const evLabel = ( ev, vector, what ) => {
			if ( this.mode === 'text' ) {
				// Hier die Logik für das Bearbeiten eines Labels einfügen
				const ah = evHover( ev, vector, 'arrow' );
				const th = evHover( ev, vector, 'text' );
				if ( ah || th ) {
					return;
				}
				if ( ev.type==='click' || ev.type==='tap' ) {
					const pos = {
						x: (vector.from.x + vector.to.x)/2,
						y: (vector.from.y + vector.to.y)/2,
					};
					this.textInput.open( vector.text, vector.textArrow, pos )
						.then( ( [ text, textArrow ] ) => {
							vector.text = text;
							vector.textArrow = textArrow;
						});
				}
					// ...
			}
		};

		const evArrowDelete = ( ev, vector, what ) => {
			if ( this.mode === 'delete' ) {
				const ah = evHover( ev, vector, 'arrow', 'delete' );
				const th = evHover( ev, vector, 'text', 'delete' );
				if ( ah || th ) {
					return;
				}
				if ( ev.type==='click' || ev.type==='tap' ) {
					vector.visible = false;
					// ...
					return;
				}
			}
		};
		const evTextDelete = ( ev, vector, what ) => {
			if ( this.mode === 'delete' ) {
				if ( evHover( ev, vector, what, 'delete' ) ) {
					return;
				}
				if ( ev.type==='click' || ev.type==='tap' ) {
					vector.text = '';
					vector.textArrow = false;
					// ...
					return;
				}
			}
		};

		const setAllEvHandler = ( v ) => {
			const events = 'mouseenter mouseleave mousedown mousemove mouseup touchstart touchmove touchend';
			v.setEvCallback( 'from', evPointMove, events );
			v.setEvCallback( 'arrow', evArrowMove, events );
			v.setEvCallback( 'to', evPointMove, events );
			v.setEvCallback( 'text', evTextMove, events );

			const events2 = 'mouseenter.l mouseleave.l click.l tap.l';
			v.setEvCallback( 'arrow', evLabel, events2 );
			v.setEvCallback( 'text', evLabel, events2 );

			const events3 = 'mouseenter.d mouseleave.d click.d tap.d';
			v.setEvCallback( 'arrow', evArrowDelete, events3 );
			v.setEvCallback( 'text', evTextDelete, events3 );
		};

		this.stage.on( 'mousedown touchstart', ( ev ) => {
			if ( this.mode === 'pencil' ) {
				const val = this.snapGridPos( getPosOfEvent( this.stage, ev ) );
				if ( val ) {
					const pos = this.val2pos( val );
					const v = new vector( this.layer, stylesObj, pos );
					this.vectCreating = v;
					[ 'from', 'arrow', 'to' ].forEach( name => v.setStyle( name, 'create' ) );
				}
			}
		});

		this.stage.on( 'mousemove touchmove', ( ev ) => {
			// Create Vector move?
			if ( this.mode === 'pencil' && this.vectCreating ) {
				const val = this.snapGridPos( getPosOfEvent( this.stage, ev ) );
				if ( val ) {
					const pos = this.val2pos( val );
					this.vectCreating.to = pos;
					this.vectCreating.repos();
				}
			}

			// Point / Arrow move?
			const vectMoving = this.vectMoving;
			if ( this.mode === 'move' && vectMoving ) {
				const whatSaved = this.vectMovingWhat;
				const vectStartPos = this.vectStartPos;
				const pos = getPosOfEvent( this.stage, ev );
				const diffPos = vectDiff( this.mouseStartPos, pos );

				if ( whatSaved === 'text' && this.vectStartPos ) {
					// text Moving
					const newPos = vectDiff( vectStartPos, diffPos );
					vectMoving.textPos = newPos;
					// log: Text bewegt

				} else if ( whatSaved === 'arrow' ) {
					// Arrow moving
					// Versuche zunächst, den from-Punkt zu snappen
					const newFromPos = vectDiff( vectStartPos.from, diffPos );
					let [ snappedFromVal, fromIsSnapped ] = this.snapGridPosIs( newFromPos );
					let snappedToVal = null, toIsSnapped;
					let snappedToPos = null, snappedFromPos = null;

					if ( snappedFromVal !== null ) {
						snappedFromPos = this.val2pos( snappedFromVal );
						if ( fromIsSnapped ) {
							// FROM wurde gesnappt: korrigiere TO entsprechend
							if ( snappedFromPos !== null ) {
								snappedToPos = vectDiff( vectStartPos.to, vectDiff( vectStartPos.from, snappedFromPos ) );
								// Ist der neue TO gültig?
								[ snappedToVal, toIsSnapped ] = this.snapGridPosIs( snappedToPos );
							}
						} else {
							// from-Punkt konnte nicht gesnappt werden, versuche to-Punkt zu bewegen (ggf. snapped)
							const newToPos = vectDiff( vectStartPos.to, diffPos );
							[ snappedToVal, toIsSnapped ] = this.snapGridPosIs( newToPos );
							if ( snappedToVal !== null ) {
								snappedToPos = this.val2pos( snappedToVal );
								// Wenn to gesnappt: from neu berechnen
								if ( snappedToPos !== null ) {
									snappedFromPos = vectDiff( vectStartPos.from, vectDiff( vectStartPos.to, snappedToPos ) );
									[ snappedFromVal, fromIsSnapped ] = this.snapGridPosIs( snappedFromPos );
								}
							}
						}
					}
					if ( snappedFromVal && snappedToVal ) {
						vectMoving.pos({ from: snappedFromPos, to: snappedToPos });
						// log: move arrow erfolgreich, from und to gesetzt
					} else {
						// log: move arrow nicht möglich, snappedFromPos oder snappedToPos ungültig
					}

				} else {

					// Nur Point moving
					const newPos = vectDiff( vectStartPos[whatSaved], diffPos );
					const val = this.snapGridPos( newPos );
					if ( val !== null ) {
						const snappedPos = this.val2pos( val );
						if ( snappedPos !== null ) {
							vectMoving[whatSaved] = snappedPos;
							// Log: move point [what] of vector
						} else {
							// log: move point [what] of vector nicht möglich
						}
					} else {
						// log: move point [whatSaved] of vector nicht möglich
					}
				}

			}
		});

		this.stage.on( 'mouseup touchend', () => {
			// End Create?
			if ( this.mode === 'pencil' && this.vectCreating ) {
				const v = this.vectCreating;
				if ( !samePoint( v.to, v.from ) ) {
					[ 'from', 'arrow', 'to' ].forEach( name => v.setStyle( name, 'normal' ) );
					setAllEvHandler(v);
					this.allVects.push( v );
				} else {
					v.destroy();
				}
				this.vectCreating = null;
			}

			// End Move Point / Arrow?
			if ( this.mode=='move' && this.vectMoving ) {
				this.vectMoving.setStyle( this.vectMovingWhat, 'normal' );
				// log: Ende moving
				this.vectMoving = null;
			}
		});

		this.stage.on( 'mouseleave', ( ev ) => {
			if ( this.mode === 'pencil' && this.vectCreating ) {
				const v = this.vectCreating;
				v.destroy();
				// log: Ende creating
				this.vectCreating = null;
			}

			if ( this.mode=='move' && this.vectMoving ) {
				this.vectMoving.setStyle( this.vectMovingWhat, 'normal' );
				// log: Ende moving
				this.vectMoving = null;
			}
		});

	}

	///////////////////////////////////

	regUndo ( obj ) {
		this.undoList.push( obj );
	}

	///////////////////////////////////

	setMode ( mode ) {
		if ( mode!== 'none' && this.opts.readonly ) {
			return;
		}
		this.mode = mode;

		this.base.postLog( 'mode', { mode } );
		registerLog( 'mode',
			'Ein Modus wurde gewählt', {
				mode: 'Gewählter Modus none|pencil|move|text|delete',
		});
	}

	async clearAll () {
		this.base.postLog( 'clearAllDlg', {} );
		registerLog( 'clearAllDlg', 'Dialog "Alle Elemente löschen?" eingeblendet' );
		const res = await showDialog('Sollen wirklich alle Vektoren und Beschriftungen gelöscht werden?');

		if ( res ) {
			this.base.postLog( 'clearAll', {} );
			registerLog( 'clearAll', 'Dialog bestätigt, alle Elemente wurden gelöscht' );
			// ...
		} else {
			this.base.postLog( 'clearAllCancel', {} );
			registerLog( 'clearAllCancel', 'Dialog abgebrochen, keine Elemente wurden gelöscht' );
		}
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