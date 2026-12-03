const choices=[...document.querySelectorAll('[data-card-choice]')];
const printButton=document.getElementById('printCards');
const printLabel=document.getElementById('printLabel');
const selectAll=document.getElementById('selectAllCards');
const clearCards=document.getElementById('clearCards');
const count=document.getElementById('selectedCount');
const size=document.getElementById('cardSize');
const sizeInfo=document.getElementById('sizeInfo');
function updateSelection(){
  let selected=0;
  for(const checkbox of choices){
    checkbox.closest('.card-item').dataset.selected=String(checkbox.checked);
    if(checkbox.checked)selected++;
  }
  document.body.dataset.selectionEmpty=String(selected===0);
  count.textContent=selected+' dari '+choices.length+' kartu dipilih';
  printButton.disabled=selected===0;
  printLabel.textContent=selected?'Cetak '+selected+' kartu':'Cetak pilihan';
  selectAll.disabled=selected===choices.length;
  clearCards.disabled=selected===0;
}
for(const checkbox of choices)checkbox.addEventListener('change',updateSelection);
selectAll.addEventListener('click',()=>{choices.forEach(c=>c.checked=true);updateSelection()});
clearCards.addEventListener('click',()=>{choices.forEach(c=>c.checked=false);updateSelection()});
function updateSize(){
  const large=size.value==='large';
  document.body.dataset.cardSize=large?'large':'compact';
  sizeInfo.textContent=large
    ? 'Marker 50 mm. Gunakan ukuran ini jika kamera sulit mengenali marker berukuran kecil.'
    : 'Marker 35 mm. Cocok untuk label pakaian berukuran kecil; uji pemindaian sebelum mencetak banyak.';
}
size.addEventListener('change',updateSize);
printButton.addEventListener('click',()=>{if(choices.some(c=>c.checked))window.print()});
updateSelection();
updateSize();
