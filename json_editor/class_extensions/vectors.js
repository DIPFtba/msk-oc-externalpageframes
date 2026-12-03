
import Konva from 'konva/lib/Core'
import { Line } from 'konva/lib/shapes/Line'
import { Arrow } from 'konva/lib/shapes/Arrow'
import { Circle } from 'konva/lib/shapes/Circle'
import { Text } from 'konva/lib/shapes/Text'

const num = ( v, def ) => v === undefined || v === null || v === '' ? def : +v;

//////////////////////////////////////////////////////////////////////////////

class vector {
	#from
	#to
	#styles

	constructor ( from, to, layer, styles={} ) {
		this.#from = from;
		this.#to = to;
		this.#styles = styles;
		this.layer = layer;
		this.createKObj();
	}

	createKObj () {
		const hasCoord = [ this.#from, this.#to ].every( coord => coord && coord.x !== undefined && coord.y !== undefined );
		if ( !this.layer || !hasCoord ) {
			delete this.kObj;
			return;
		}
		this.kObj = new Konva.Arrow({
			points: [ this.#from.x, this.#from.y, this.#to.x, this.#to.y ],
			...this.#styles,
		});
		if ( this.kObj ) {
			this.layer.add(this.kObj);
		}
	}

	updateKObj () {
		if ( !this.kObj ) {
			this.createKObj();
			if ( !this.kObj ) {
				return;
			}
		}
		this.kObj.points([ this.#from.x, this.#from.y, this.#to.x, this.#to.y ]);
	}

	set from ( value ) {
		this.#from = value;
		this.updateKObj();
	}

	set to ( value ) {
		this.#to = value;
		this.updateKObj();
	}
}

//////////////////////////////////////////////////////////////////////////////

export class vectorsFromSchema {

	constructor ( base, opts = {}, addMods={} ) {

		base.incInitCnt();

		this.base = base;
		this.stage = base.stage;
		this.opts = opts;

		if ( opts.width <= 0 ) {
			opts.width += base.width;
		}
		if ( opts.height <= 0 ) {
			opts.height += base.height;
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
		this.xd = opts.xAxis.valTo - opts.xAxis.valFrom;
		this.yfr = opts.yAxis.valFrom;
		this.yd = opts.yAxis.valTo - opts.yAxis.valFrom;

		// gleiche Skalierung: kleinere Pixelzahl pro Einheit für beide Achsen, Breite wird ggf. nicht ausgeschöpft
		if ( opts.equalScale ) {
			const unit = Math.min( this.plotWidth / this.xd, this.plotHeight / this.yd );
			this.plotWidth = unit * this.xd;
			this.plotHeight = unit * this.yd;
		}

		//////////

		this.layer = new Konva.Layer();
		this.stage.add(this.layer);

		this.initScene();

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