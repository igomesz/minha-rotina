import test from 'node:test';
import assert from 'node:assert/strict';
import {formatStudyTime} from '../src/study-time.js';

test('formata minutos de estudo como horas e minutos',()=>{
 assert.equal(formatStudyTime(0),'0 min');
 assert.equal(formatStudyTime(59),'59 min');
 assert.equal(formatStudyTime(60),'1 h');
 assert.equal(formatStudyTime(65),'1 h 5 min');
 assert.equal(formatStudyTime(130),'2 h 10 min');
});

test('rejeita totais de estudo inválidos',()=>{
 for(const value of [-1,1.5,Number.NaN,Number.POSITIVE_INFINITY])assert.throws(()=>formatStudyTime(value),RangeError);
});
