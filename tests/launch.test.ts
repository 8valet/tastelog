import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,applyCommand,publishState} from '../lib/library/model.ts';
import {parseTransfer,csvColumns,reviewRows,exactMatch} from '../lib/library/transfer.ts';
import {dailyShelf} from '../lib/library/daily.ts';

test('A reviewed bulk save is private, atomic, resumable and reversible only before another edit',()=>{
  const rows=parseTransfer('Name,Year,Watched Date,Rating\n'+Array.from({length:850},(_,i)=>'Rain '+i+',2019,2026-03-05,4').join('\n'),'movies');
  const before=emptyState();
  const state=applyCommand(before,{op:'transfer',rows},'bulk');
  assert.equal(state.events.length,850);
  assert.equal(state.records.length,850);
  assert.equal(publishState(state).works.length,0);
  assert.equal(reviewRows(state,rows).filter(x=>!x.issue).length,0);
  assert.throws(()=>applyCommand(before,{op:'transfer',rows:[...rows,rows[0]]},'bad'));
  assert.equal(before.records.length,0);
  const undo={op:'undo-transfer',request:'bulk'};
  assert.throws(()=>applyCommand(state,{...undo,request:'other'},'wrong'));
  const next=applyCommand(state,{op:'transfer',history:true,rows:[{...rows[0],date:'2026-04-05'}]},'history');
  assert.throws(()=>applyCommand(next,undo,'late'));
  const reverted=applyCommand(next,{...undo,request:'history'},'revert');
  assert.deepEqual(reverted.events,state.events);
  assert.deepEqual(reverted.works,state.works);
  const cleared=applyCommand(state,undo,'revert');
  assert.deepEqual([cleared.works,cleared.records,cleared.events],[[],[],[]]);
});

test('Map spreadsheet columns, choose the score scale and keep diary and watchlist dates distinct',()=>{
  const file='Game,Released,Score,Collection\n"Six, Seven",2024,9,Playing';
  assert.deepEqual(csvColumns(file),['Game','Released','Score','Collection']);
  assert.deepEqual(parseTransfer(file,'games',{title:0,year:1,rating:2,status:3},10)[0],
    {title:'Six, Seven',year:2024,rating:4.5,type:'games',status:'active',date:null,review:'',creator:'',progress:0});
  assert.throws(()=>parseTransfer(file,'games',{title:0,status:0}));
  assert.throws(()=>parseTransfer(file,'games',{title:0,year:8}));
  const watchlist=parseTransfer('Date,Name,Year,Letterboxd URI\n2025-12-01,Night Sky,2012,https://example.test','books')[0];
  assert.equal(watchlist.type,'movies');assert.equal(watchlist.date,null);assert.equal(watchlist.status,'backlog');
  const book=parseTransfer('Title,Author,Exclusive Shelf,Date Read\nStar,Robin Dawn,read,2024/1/5','movies')[0];
  assert.equal(book.date,'2024-01-05');
  const works=applyCommand(emptyState(),{op:'transfer',rows:[watchlist]},'x').works;
  assert.equal(exactMatch(works[0],works)?.id,works[0].id);
  assert.equal(exactMatch(works[0],[...works,...works]),undefined);
  assert.equal(exactMatch(works[0],[{...works[0],year:null}]),undefined);
});

test('Edition details survive import and mismatched editions and credits never get a suggested merge',()=>{
  const csv='Title,Author,Original Publication Year,Exclusive Shelf,ISBN13,Number of Pages,Publisher,Date Read\n' +
    'Sky,J. River,2019,read,"=""9780306406157""",222,Fog Press,2024/5/3';
  const rows=parseTransfer(csv,'movies');
  const state=applyCommand(emptyState(),{op:'transfer',rows},'book');
  const [work]=state.works;
  assert.deepEqual(work.book,{authors:['J. River'],isbn:'9780306406157',pages:222,publisher:'Fog Press'});
  assert.equal(exactMatch(work,[{...work,book:{authors:['A. North']}}]),undefined);
  assert.equal(exactMatch(work,[{...work,book:{...work.book!,isbn:'0306406152'}}])?.id,work.id);
  assert.equal(exactMatch(work,[{...work,book:{...work.book!,isbn:'123456789X'}}]),undefined);
  assert.equal(exactMatch(work,[work])?.id,work.id);
  assert.equal(reviewRows(state,[{...rows[0],date:'2026-01-02',isbn:'123456789X'}],true)[0].target,undefined);
  const album=applyCommand(emptyState(),{op:'transfer',rows:parseTransfer('Title,Artist,Year\nHome,River,2022','music')},'album').works[0];
  assert.equal(exactMatch(album,[{...album,music:{credits:['Stone'],kind:'album'}}]),undefined);
  assert.equal(exactMatch(album,[{...album,music:{credits:['River'],kind:'track'}}]),undefined);
  assert.throws(()=>parseTransfer(csv.replace('9780306406157','9780306406158'),'books'),/ISBN/);
});

test('An expired retry ID cannot attach unrelated titles to an undo receipt',()=>{
  const rows=parseTransfer('Title\nSky','movies');
  const state=applyCommand(emptyState(),{op:'transfer',rows},'old');
  state.applied=[];
  assert.throws(()=>applyCommand(state,{op:'transfer',rows:[{...rows[0],title:'Other'}]},'old'));
  assert.throws(()=>applyCommand(state,{op:'edit',workId:state.works[0].id,patch:{rating:4}},'old'));
});

test('Daily shelf respects dates, deleted and hidden titles and never invents a memory',()=>{
  const rows=parseTransfer('Name,Year,Watched Date,Rating\nNorth,2020,2024-03-04,5\nWest,2020,2026-03-01,4\nEast,2021,2027-03-04,5','movies');
  const state=applyCommand(emptyState(),{op:'transfer',rows},'one');
  const today='2026-03-04';
  const shelf=dailyShelf(state,today);
  assert.deepEqual(shelf.milestones,[{n:1,date:'2024-03-04'}]);
  assert.equal(shelf.memory?.title,'North');assert.equal(shelf.month,1);
  assert.deepEqual(shelf.years.map(y=>y.year),['2026','2024']);
  state.events[0].deletedAt=state.events[0].createdAt;
  assert.equal(dailyShelf(state,today).memory,undefined);
  state.preferences={visibleTypes:['games']};
  assert.equal(dailyShelf(state,today).month,0);
  assert.equal(dailyShelf(state,today).spot,undefined);
});
