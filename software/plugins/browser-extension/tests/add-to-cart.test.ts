// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { addToCartButton } from '../src/adapters/add-to-cart';

describe('addToCartButton', () => {
  it("recognizes stores' Add to cart buttons, including clicks on their inner text", () => {
    document.body.innerHTML = `
      <input id="amazon" type="submit" value="Add to Cart" />
      <button id="walmart"><span id="inner">Add to cart</span></button>
      <button id="target" aria-label="Add to cart - Desk lamp">+</button>`;
    for (const id of ['amazon', 'inner', 'target'])
      expect(addToCartButton(document.getElementById(id))).not.toBeNull();
  });
  it('recognizes buttons named only by their ID, name or a separate label', () => {
    document.body.innerHTML = `
      <input id="add-to-cart-button" type="submit" />
      <input id="named" name="submit.add-to-cart" type="submit" />
      <input id="labelled" type="submit" aria-labelledby="announce" />
      <span id="announce">Add to Cart</span>`;
    for (const id of ['add-to-cart-button', 'named', 'labelled'])
      expect(addToCartButton(document.getElementById(id))).not.toBeNull();
  });
  it('ignores other buttons such as Buy Now and Add to list', () => {
    document.body.innerHTML = `
      <input id="buy" type="submit" value="Buy Now" />
      <button id="list">Add to List</button>
      <p id="text">Add to cart</p>`;
    for (const id of ['buy', 'list', 'text'])
      expect(addToCartButton(document.getElementById(id))).toBeNull();
  });
});
