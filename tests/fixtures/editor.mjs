// Use the contextual action instead of leaving the collection for the title page.
export async function openEditor(page,cover){
  await cover.click({button:'right'});
  await page.getByRole('dialog').getByRole('button',{name:'More options',exact:true}).click();
}
