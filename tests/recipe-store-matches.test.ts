import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {recipeStoreMatches} from '../src/services/recipe-store-matches';

const pack=(title:string,category='Vegetables',stock=3)=>({
 id:title,title,brand:'Unbranded',pack:'500 g',category,stock,priceMinor:2500,
});

test('ingredient suggestions preserve the food type and prefer available RS packs',()=>{
 const tomato=pack('Hybrid Tomato (Thakkali)');
 const products=[pack('Tomato',undefined,0),pack('Tomato Ketchup','Sauces'),tomato,pack('Potato')];
 assert.deepEqual(recipeStoreMatches('tomatoes, finely chopped',products),[tomato,products[0]]);
 assert.deepEqual(recipeStoreMatches('tomato paste',products),[]);
 assert.deepEqual(recipeStoreMatches('water',[pack('Watermelon','Fruits')]),[]);
});

test('milk suggestions distinguish dairy from drinks and milk powder',()=>{
 const milk=pack('Toned Milk','Dairy');
 const products=[pack('Coconut Milk','Beverages'),milk,pack('Milk Powder','Dairy')];
 assert.deepEqual(recipeStoreMatches('milk',products),[milk]);
});
