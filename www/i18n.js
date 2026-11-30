// Lightweight localization layer. UI code keeps authoring English strings; this
// module translates DOM text and attributes as they appear, and exposes t() for
// text drawn directly on the canvas.

const STORAGE_KEY = 'toastLanguage';
const CODES = ['fr', 'it', 'de', 'es', 'zh', 'ja', 'ko', 'pt'];

export const LANGUAGES = [
  { code: 'en', name: 'English', flag: 'gb' },
  { code: 'fr', name: 'Français', flag: 'fr' },
  { code: 'it', name: 'Italiano', flag: 'it' },
  { code: 'de', name: 'Deutsch', flag: 'de' },
  { code: 'es', name: 'Español', flag: 'es' },
  { code: 'zh', name: '简体中文', flag: 'cn' },
  { code: 'ja', name: '日本語', flag: 'jp' },
  { code: 'ko', name: '한국어', flag: 'kr' },
  { code: 'pt', name: 'Português (Brasil)', flag: 'br' },
];

// English -> [fr, it, de, es, zh, ja, ko, pt]
const RAW = {
  'Story Mode': ['Mode Histoire', 'Modalità Storia', 'Story-Modus', 'Modo Historia', '故事模式', 'ストーリーモード', '스토리 모드', 'Modo História'],
  'Endless Mode': ['Mode Infini', 'Modalità Infinita', 'Endlos-Modus', 'Modo Infinito', '无尽模式', 'エンドレスモード', '무한 모드', 'Modo Infinito'],
  'Wishlist': ['Liste de souhaits', 'Lista desideri', 'Wunschliste', 'Lista de deseos', '加入愿望单', 'ウィッシュリスト', '찜하기', 'Lista de desejos'],
  'Multiplayer': ['Multijoueur', 'Multigiocatore', 'Mehrspieler', 'Multijugador', '多人游戏', 'マルチプレイ', '멀티플레이', 'Multijogador'],
  'Race': ['Course', 'Gara', 'Rennen', 'Carrera', '竞速', 'レース', '레이스', 'Corrida'],
  'Create room': ['Créer une salle', 'Crea stanza', 'Raum erstellen', 'Crear sala', '创建房间', 'ルーム作成', '방 만들기', 'Criar sala'],
  'Join': ['Rejoindre', 'Entra', 'Beitreten', 'Unirse', '加入', '参加', '참가', 'Entrar'],
  'Ready!': ['Prêt !', 'Pronto!', 'Bereit!', '¡Listo!', '准备！', '準備OK！', '준비!', 'Pronto!'],
  'Rematch': ['Revanche', 'Rivincita', 'Revanche', 'Revancha', '再来一局', '再戦', '재대결', 'Revanche'],
  'Shop': ['Boutique', 'Negozio', 'Shop', 'Tienda', '商店', 'ショップ', '상점', 'Loja'],
  'Privacy': ['Confidentialité', 'Privacy', 'Datenschutz', 'Privacidad', '隐私政策', 'プライバシー', '개인정보', 'Privacidade'],
  'Community Rules': ['Règles de la communauté', 'Regole della community', 'Community-Regeln', 'Normas de la comunidad', '社区规则', 'コミュニティルール', '커뮤니티 규칙', 'Regras da comunidade'],
  'Imprint': ['Mentions légales', 'Note legali', 'Impressum', 'Aviso legal', '法律信息', '運営者情報', '사업자 정보', 'Informações legais'],
  'Settings': ['Paramètres', 'Impostazioni', 'Einstellungen', 'Ajustes', '设置', '設定', '설정', 'Configurações'],
  'Exit': ['Quitter', 'Esci', 'Beenden', 'Salir', '退出', '終了', '종료', 'Sair'],
  'Language': ['Langue', 'Lingua', 'Sprache', 'Idioma', '语言', '言語', '언어', 'Idioma'],
  '🌐 Language': ['🌐 Langue', '🌐 Lingua', '🌐 Sprache', '🌐 Idioma', '🌐 语言', '🌐 言語', '🌐 언어', '🌐 Idioma'],
  'Thanks for playing!': ['Merci d’avoir joué !', 'Grazie per aver giocato!', 'Danke fürs Spielen!', '¡Gracias por jugar!', '感谢游玩！', '遊んでくれてありがとう！', '플레이해 주셔서 감사합니다!', 'Obrigado por jogar!'],
  'You can close this game window now.': ['Vous pouvez fermer cette fenêtre.', 'Ora puoi chiudere questa finestra.', 'Du kannst dieses Fenster jetzt schließen.', 'Ya puedes cerrar esta ventana.', '现在可以关闭游戏窗口了。', 'ゲームウィンドウを閉じてください。', '이제 게임 창을 닫아도 됩니다.', 'Você já pode fechar esta janela.'],
  'Back to main menu': ['Retour au menu principal', 'Torna al menu principale', 'Zurück zum Hauptmenü', 'Volver al menú principal', '返回主菜单', 'メインメニューへ', '메인 메뉴로', 'Voltar ao menu principal'],
  'Back to Main Menu': ['Retour au menu principal', 'Torna al menu principale', 'Zurück zum Hauptmenü', 'Volver al menú principal', '返回主菜单', 'メインメニューへ', '메인 메뉴로', 'Voltar ao menu principal'],
  'Back to menu': ['Retour au menu', 'Torna al menu', 'Zurück zum Menü', 'Volver al menú', '返回菜单', 'メニューへ戻る', '메뉴로', 'Voltar ao menu'],
  'Back to Menu': ['Retour au menu', 'Torna al menu', 'Zurück zum Menü', 'Volver al menú', '返回菜单', 'メニューへ戻る', '메뉴로', 'Voltar ao menu'],
  'Retry': ['Réessayer', 'Riprova', 'Nochmal', 'Reintentar', '重试', 'リトライ', '재시도', 'Tentar de novo'],
  'Next': ['Suivant', 'Avanti', 'Weiter', 'Siguiente', '下一关', '次へ', '다음', 'Próximo'],
  'Menu': ['Menu', 'Menu', 'Menü', 'Menú', '菜单', 'メニュー', '메뉴', 'Menu'],
  'Back': ['Retour', 'Indietro', 'Zurück', 'Atrás', '返回', '戻る', '뒤로', 'Voltar'],
  'Close': ['Fermer', 'Chiudi', 'Schließen', 'Cerrar', '关闭', '閉じる', '닫기', 'Fechar'],
  'Cancel': ['Annuler', 'Annulla', 'Abbrechen', 'Cancelar', '取消', 'キャンセル', '취소', 'Cancelar'],
  'Restart': ['Recommencer', 'Ricomincia', 'Neustart', 'Reiniciar', '重新开始', 'リスタート', '다시 시작', 'Reiniciar'],
  'Leaderboard': ['Classement', 'Classifica', 'Bestenliste', 'Clasificación', '排行榜', 'ランキング', '순위표', 'Placar'],
  'Level Select': ['Choix du niveau', 'Selezione livello', 'Levelauswahl', 'Elegir nivel', '选择关卡', 'レベル選択', '레벨 선택', 'Escolher fase'],
  'Level select': ['Choix du niveau', 'Selezione livello', 'Levelauswahl', 'Elegir nivel', '选择关卡', 'レベル選択', '레벨 선택', 'Escolher fase'],
  'Select Level': ['Choisir un niveau', 'Seleziona livello', 'Level wählen', 'Selecciona nivel', '选择关卡', 'レベルを選択', '레벨 선택', 'Selecionar fase'],
  'Back to result': ['Retour au résultat', 'Torna al risultato', 'Zurück zum Ergebnis', 'Volver al resultado', '返回结果', '結果へ戻る', '결과로', 'Voltar ao resultado'],
  'Toast Shop': ['Boutique à toasts', 'Negozio dei toast', 'Toast-Shop', 'Tienda de tostadas', '吐司商店', 'トーストショップ', '토스트 상점', 'Loja de torradas'],
  'Collection': ['Collection', 'Collezione', 'Sammlung', 'Colección', '收藏', 'コレクション', '컬렉션', 'Coleção'],
  'Your Collection': ['Votre collection', 'La tua collezione', 'Deine Sammlung', 'Tu colección', '你的收藏', 'あなたのコレクション', '내 컬렉션', 'Sua coleção'],
  'Enter code': ['Saisir le code', 'Inserisci il codice', 'Code eingeben', 'Introduce el código', '输入兑换码', 'コードを入力', '코드 입력', 'Digite o código'],
  'Redeem': ['Utiliser', 'Riscatta', 'Einlösen', 'Canjear', '兑换', '引き換える', '코드 사용', 'Resgatar'],
  'View Collection': ['Voir la collection', 'Vedi collezione', 'Sammlung ansehen', 'Ver colección', '查看收藏', 'コレクションを見る', '컬렉션 보기', 'Ver coleção'],
  'Back to Shop': ['Retour à la boutique', 'Torna al negozio', 'Zurück zum Shop', 'Volver a la tienda', '返回商店', 'ショップへ戻る', '상점으로', 'Voltar à loja'],
  'Mystery Toast Pack': ['Pack de toasts mystère', 'Pacchetto toast misterioso', 'Mystery-Toastpaket', 'Paquete misterioso', '神秘吐司包', 'ミステリートーストパック', '미스터리 토스트 팩', 'Pacote misterioso'],
  'Every pack includes a reward': ['Chaque pack contient une récompense', 'Ogni pacchetto contiene un premio', 'Jedes Paket enthält eine Belohnung', 'Cada paquete incluye un premio', '每个包都有奖励', '必ず報酬が入っています', '모든 팩에 보상이 들어 있어요', 'Todo pacote tem uma recompensa'],
  'Buy · 100 crumbs': ['Acheter · 100 miettes', 'Compra · 100 briciole', 'Kaufen · 100 Krümel', 'Comprar · 100 migas', '购买 · 100 面包屑', '購入 · 100 クラム', '구매 · 100 부스러기', 'Comprar · 100 migalhas'],
  'Continue Opening Pack': ['Continuer l’ouverture', 'Continua ad aprire', 'Paket weiter öffnen', 'Seguir abriendo', '继续开包', 'パックを開け続ける', '팩 계속 열기', 'Continuar abrindo'],
  'New cosmetic added to your collection': ['Nouveau cosmétique ajouté', 'Nuovo oggetto aggiunto alla collezione', 'Neues Kosmetikitem gesammelt', 'Nuevo cosmético añadido', '新外观已加入收藏', '新しいアイテムを入手しました', '새 꾸미기 아이템 획득', 'Novo item adicionado à coleção'],
  'You own every skin of this rarity, so it was turned into crumbs.': ['Tu as déjà tous les skins de cette rareté : ils deviennent des miettes.', 'Hai già tutte le skin di questa rarità: diventano briciole.', 'Du hast schon alle Skins dieser Seltenheit, darum gibt es Krümel.', 'Ya tienes todos los aspectos de esta rareza, así que son migas.', '你已拥有该稀有度的全部皮肤，已转换为面包屑。', 'このレアリティのスキンはすべて持っているので、クラムに変換されました。', '이 등급의 스킨을 모두 가지고 있어서 부스러기로 바뀌었어요.', 'Você já tem todas as skins desta raridade, então virou migalhas.'],
  'Achievement unlocked!': ['Succès débloqué !', 'Obiettivo sbloccato!', 'Erfolg freigeschaltet!', '¡Logro desbloqueado!', '成就已解锁！', '実績解除！', '업적 달성!', 'Conquista desbloqueada!'],
  'Toast Skins': ['Skins de toast', 'Skin dei toast', 'Toast-Skins', 'Aspectos de tostada', '吐司外观', 'トーストスキン', '토스트 스킨', 'Skins de torrada'],
  'Trail Skins': ['Traînées', 'Skin delle scie', 'Spuren', 'Estelas', '拖尾外观', 'トレイル', '트레일', 'Rastros'],
  'Cursors': ['Curseurs', 'Cursori', 'Cursor', 'Cursores', '光标', 'カーソル', '커서', 'Cursores'],
  'Classic Spatula': ['Spatule classique', 'Spatola classica', 'Klassischer Pfannenwender', 'Espátula clásica', '经典锅铲', 'クラシックフライ返し', '클래식 뒤집개', 'Espátula clássica'],
  'Bronze Spatula': ['Spatule de bronze', 'Spatola di bronzo', 'Bronze-Pfannenwender', 'Espátula de bronce', '青铜锅铲', 'ブロンズのフライ返し', '브론즈 뒤집개', 'Espátula de bronze'],
  'Silver Spatula': ['Spatule d’argent', 'Spatola d’argento', 'Silber-Pfannenwender', 'Espátula de plata', '白银锅铲', 'シルバーのフライ返し', '실버 뒤집개', 'Espátula de prata'],
  'Gold Spatula': ['Spatule d’or', 'Spatola d’oro', 'Gold-Pfannenwender', 'Espátula de oro', '黄金锅铲', 'ゴールドのフライ返し', '골드 뒤집개', 'Espátula de ouro'],
  'Diamond Spatula': ['Spatule de diamant', 'Spatola di diamante', 'Diamant-Pfannenwender', 'Espátula de diamante', '钻石锅铲', 'ダイヤモンドのフライ返し', '다이아몬드 뒤집개', 'Espátula de diamante'],
  'Community Spatula': ['Spatule communautaire', 'Spatola della community', 'Community-Pfannenwender', 'Espátula de la comunidad', '社区锅铲', 'コミュニティのフライ返し', '커뮤니티 뒤집개', 'Espátula da comunidade'],
  'Hold the #1 time on 5 story levels': ['Ayez le meilleur temps sur 5 niveaux de l’histoire', 'Detieni il tempo n. 1 in 5 livelli della storia', 'Halte die #1-Zeit in 5 Story-Levels', 'Ten el tiempo n.º 1 en 5 niveles de historia', '在 5 个剧情关卡保持第 1 名', 'ストーリーの 5 レベルで 1 位を保持', '스토리 레벨 5개에서 1위 기록 보유', 'Tenha o tempo nº 1 em 5 fases da história'],
  'Hold the #1 time on a community level': ['Ayez le meilleur temps d’un niveau communautaire', 'Detieni il tempo n. 1 in un livello della community', 'Halte die #1-Zeit in einem Community-Level', 'Ten el tiempo n.º 1 en un nivel de la comunidad', '在任一社区关卡保持第 1 名', 'コミュニティのレベルで 1 位を保持', '커뮤니티 레벨에서 1위 기록 보유', 'Tenha o tempo nº 1 em uma fase da comunidade'],
  'Always yours': ['Toujours à vous', 'Sempre tua', 'Gehört immer dir', 'Siempre tuya', '永久拥有', 'いつでも使える', '항상 사용 가능', 'Sempre sua'],
  'Held': ['Détenu', 'Posseduto', 'Gehalten', 'En tu poder', '已持有', '保持中', '보유 중', 'Em posse'],
  'Hold a #1 time on any level': ['Ayez le meilleur temps d’un niveau', 'Detieni il tempo n. 1 in un livello', 'Halte die #1-Zeit in einem Level', 'Ten el tiempo n.º 1 en un nivel', '在任一关卡保持第 1 名', 'どこかのレベルで 1 位を保持', '아무 레벨에서나 1위 기록 보유', 'Tenha o tempo nº 1 em uma fase'],
  'Hold a #2 time or better': ['Soyez 2e ou mieux', 'Sii 2º o meglio', 'Halte Platz 2 oder besser', 'Sé 2.º o mejor', '保持第 2 名或更好', '2 位以上を保持', '2위 이상 기록 보유', 'Fique em 2º ou melhor'],
  'Hold a #3 time or better': ['Soyez 3e ou mieux', 'Sii 3º o meglio', 'Halte Platz 3 oder besser', 'Sé 3.º o mejor', '保持第 3 名或更好', '3 位以上を保持', '3위 이상 기록 보유', 'Fique em 3º ou melhor'],
  'Hold a top-3 time on any story level. Lose the place and the cursor goes with it.': ['Ayez un temps du top 3 sur un niveau de l’histoire. Perdez la place et le curseur part avec.', 'Detieni un tempo nella top 3 di un livello della storia. Se perdi il posto, perdi il cursore.', 'Halte eine Top-3-Zeit in einem Story-Level. Verlierst du den Platz, ist auch der Cursor weg.', 'Ten un tiempo del top 3 en un nivel de historia. Si pierdes el puesto, pierdes el cursor.', '在任一剧情关卡保持前三名。名次被超越，光标也会失去。', 'ストーリーのレベルでトップ 3 のタイムを保持しよう。順位を失うとカーソルも失います。', '스토리 레벨에서 상위 3위 기록을 유지하세요. 순위를 잃으면 커서도 잃어요.', 'Tenha um tempo no top 3 de uma fase da história. Perdeu o lugar, perdeu o cursor.'],
  'Start the game through Steam to earn podium cursors.': ['Lancez le jeu via Steam pour gagner les curseurs du podium.', 'Avvia il gioco tramite Steam per ottenere i cursori del podio.', 'Starte das Spiel über Steam, um Podest-Cursor zu verdienen.', 'Inicia el juego desde Steam para ganar cursores de podio.', '通过 Steam 启动游戏以获得领奖台光标。', 'Steam から起動すると表彰台カーソルを獲得できます。', 'Steam으로 게임을 시작해야 시상대 커서를 얻을 수 있어요.', 'Inicie o jogo pela Steam para ganhar cursores do pódio.'],
  'Owned': ['Possédé', 'Posseduto', 'Im Besitz', 'Obtenido', '已拥有', '所持', '보유', 'Possuído'],
  'Common': ['Commun', 'Comune', 'Gewöhnlich', 'Común', '普通', 'コモン', '일반', 'Comum'],
  'Uncommon': ['Peu commun', 'Non comune', 'Ungewöhnlich', 'Poco común', '罕见', 'アンコモン', '고급', 'Incomum'],
  'Rare': ['Rare', 'Raro', 'Selten', 'Raro', '稀有', 'レア', '희귀', 'Raro'],
  'Epic': ['Épique', 'Epico', 'Episch', 'Épico', '史诗', 'エピック', '영웅', 'Épico'],
  'Legendary': ['Légendaire', 'Leggendario', 'Legendär', 'Legendario', '传说', 'レジェンダリー', '전설', 'Lendário'],
  'Not yet unlocked': ['Pas encore débloqué', 'Non ancora sbloccato', 'Noch nicht freigeschaltet', 'Aún bloqueado', '尚未解锁', '未解放', '아직 잠김', 'Ainda bloqueado'],
  'Equipped': ['Équipé', 'Equipaggiato', 'Ausgerüstet', 'Equipado', '已装备', '装備中', '장착됨', 'Equipado'],
  'Equip': ['Équiper', 'Equipaggia', 'Ausrüsten', 'Equipar', '装备', '装備', '장착', 'Equipar'],
  'Locked': ['Verrouillé', 'Bloccato', 'Gesperrt', 'Bloqueado', '未解锁', 'ロック中', '잠김', 'Bloqueado'],
  'Choose difficulty': ['Choisis la difficulté', 'Scegli la difficoltà', 'Schwierigkeit wählen', 'Elige la dificultad', '选择难度', '難易度を選択', '난이도 선택', 'Escolha a dificuldade'],
  'Super Hard': ['Super difficile', 'Super difficile', 'Super schwer', 'Súper difícil', '超级困难', 'スーパーハード', '슈퍼 하드', 'Super difícil'],
  'With aim preview': ['Avec aperçu de visée', 'Con anteprima della mira', 'Mit Zielvorschau', 'Con vista previa de puntería', '显示瞄准预览', 'エイムプレビューあり', '조준 미리보기 있음', 'Com prévia da mira'],
  'No aim preview': ['Sans aperçu de visée', 'Senza anteprima della mira', 'Ohne Zielvorschau', 'Sin vista previa de puntería', '没有瞄准预览', 'エイムプレビューなし', '조준 미리보기 없음', 'Sem prévia da mira'],
  '🔒 Beat the story on Hard to unlock': ["🔒 Termine l'histoire en Difficile pour débloquer", '🔒 Completa la storia a Difficile per sbloccare', '🔒 Schaffe die Story auf Schwer zum Freischalten', '🔒 Completa la historia en Difícil para desbloquear', '🔒 以困难难度通关故事后解锁', '🔒 ハードでストーリーをクリアすると解放', '🔒 어려움으로 스토리를 클리어하면 해금', '🔒 Termine a história no Difícil para desbloquear'],
  'Super Hard unlocked!': ['Super difficile débloqué !', 'Super difficile sbloccato!', 'Super schwer freigeschaltet!', '¡Súper difícil desbloqueado!', '超级困难已解锁！', 'スーパーハード解放！', '슈퍼 하드 해금!', 'Super difícil desbloqueado!'],
  'Story Mode without aim preview': ['Mode Histoire sans aperçu de visée', 'Modalità Storia senza anteprima della mira', 'Story-Modus ohne Zielvorschau', 'Modo Historia sin vista previa de puntería', '没有瞄准预览的故事模式', 'エイムプレビューなしのストーリーモード', '조준 미리보기 없는 스토리 모드', 'Modo História sem prévia da mira'],
  'Music volume': ['Volume de la musique', 'Volume musica', 'Musiklautstärke', 'Volumen de música', '音乐音量', '音楽の音量', '음악 볼륨', 'Volume da música'],
  '🔊 Sound on': ['🔊 Son activé', '🔊 Audio attivo', '🔊 Ton an', '🔊 Sonido activado', '🔊 声音开启', '🔊 サウンドON', '🔊 소리 켜짐', '🔊 Som ligado'],
  '🔇 Sound off': ['🔇 Son coupé', '🔇 Audio disattivato', '🔇 Ton aus', '🔇 Sonido desactivado', '🔇 声音关闭', '🔇 サウンドOFF', '🔇 소리 꺼짐', '🔇 Som desligado'],
  '⛶ Fullscreen': ['⛶ Plein écran', '⛶ Schermo intero', '⛶ Vollbild', '⛶ Pantalla completa', '⛶ 全屏', '⛶ フルスクリーン', '⛶ 전체 화면', '⛶ Tela cheia'],
  '⛶ Exit fullscreen': ['⛶ Quitter le plein écran', '⛶ Esci da schermo intero', '⛶ Vollbild beenden', '⛶ Salir de pantalla completa', '⛶ 退出全屏', '⛶ フルスクリーン解除', '⛶ 전체 화면 종료', '⛶ Sair da tela cheia'],
  'General': ['Général', 'Generale', 'Allgemein', 'General', '常规', '一般', '일반', 'Geral'],
  'Graphics': ['Graphismes', 'Grafica', 'Grafik', 'Gráficos', '画面', 'グラフィック', '그래픽', 'Gráficos'],
  'Audio': ['Audio', 'Audio', 'Audio', 'Audio', '音频', 'オーディオ', '오디오', 'Áudio'],
  'Gameplay': ['Jouabilité', 'Gameplay', 'Steuerung', 'Jugabilidad', '游戏', 'ゲームプレイ', '게임플레이', 'Jogabilidade'],
  'Graphics quality': ['Qualité graphique', 'Qualità grafica', 'Grafikqualität', 'Calidad gráfica', '画质', 'グラフィック品質', '그래픽 품질', 'Qualidade gráfica'],
  'High': ['Haute', 'Alta', 'Hoch', 'Alta', '高', '高', '높음', 'Alta'],
  'Low': ['Basse', 'Bassa', 'Niedrig', 'Baja', '低', '低', '낮음', 'Baixa'],
  'Full detail.': ['Tous les détails.', 'Massimo dettaglio.', 'Volle Details.', 'Máximo detalle.', '完整细节。', 'フルディテール。', '최대 디테일.', 'Detalhes completos.'],
  'Faster on older PCs: a slightly softer picture and no soft shadows.': ['Plus rapide sur les PC anciens : image un peu plus douce, sans ombres floues.', 'Più veloce sui PC datati: immagine un po’ più morbida e senza ombre sfumate.', 'Schneller auf älteren PCs: etwas weicheres Bild, keine weichen Schatten.', 'Más rápido en PC antiguos: imagen algo más suave y sin sombras difuminadas.', '旧电脑上更流畅：画面略微柔和，无柔和阴影。', '古いPCでも軽快に：画面が少し柔らかくなり、ぼかし影がなくなります。', '오래된 PC에서 더 빠름: 화면이 약간 부드러워지고 흐린 그림자가 없어집니다.', 'Mais rápido em PCs antigos: imagem um pouco mais suave e sem sombras suaves.'],
  'FPS limit': ['Limite FPS', 'Limite FPS', 'FPS-Limit', 'Límite de FPS', '帧率上限', 'FPS上限', 'FPS 제한', 'Limite de FPS'],
  'Unlimited': ['Illimité', 'Illimitato', 'Unbegrenzt', 'Ilimitado', '无限制', '無制限', '무제한', 'Ilimitado'],
  'Resolution': ['Résolution', 'Risoluzione', 'Auflösung', 'Resolución', '分辨率', '解像度', '해상도', 'Resolução'],
  'Native': ['Native', 'Nativa', 'Nativ', 'Nativa', '原生', 'ネイティブ', '기본', 'Nativa'],
  'Stretch to screen': ['Étirer à l’écran', 'Adatta allo schermo', 'Auf Bildschirm strecken', 'Estirar a pantalla', '拉伸至全屏', '画面に引き伸ばす', '화면에 맞게 늘리기', 'Esticar na tela'],
  'Native renders at your window size and always fills it.': ['Native utilise la taille de la fenêtre et la remplit toujours.', 'Nativa usa la dimensione della finestra e la riempie sempre.', 'Nativ rendert in Fenstergröße und füllt es immer aus.', 'Nativa usa el tamaño de la ventana y siempre la llena.', '原生分辨率按窗口大小渲染并始终填满。', 'ネイティブはウィンドウサイズで描画し、常に画面を埋めます。', '기본 해상도는 창 크기로 렌더링되며 항상 꽉 채웁니다.', 'Nativa usa o tamanho da janela e sempre a preenche.'],
  'The picture fills the whole screen.': ['L’image remplit tout l’écran.', 'L’immagine riempie tutto lo schermo.', 'Das Bild füllt den ganzen Bildschirm.', 'La imagen llena toda la pantalla.', '画面填满整个屏幕。', '映像が画面全体に広がります。', '화면 전체를 채웁니다.', 'A imagem preenche a tela inteira.'],
  'The picture keeps its shape, with black bars if needed.': ['L’image garde ses proportions, avec des bandes noires si besoin.', 'L’immagine mantiene le proporzioni, con bande nere se serve.', 'Das Bild behält sein Seitenverhältnis, notfalls mit schwarzen Balken.', 'La imagen mantiene su proporción, con barras negras si hace falta.', '画面保持比例，必要时显示黑边。', '比率を保ち、必要なら黒帯を表示します。', '비율을 유지하며 필요하면 검은 여백이 생깁니다.', 'A imagem mantém a proporção, com barras pretas se preciso.'],
  'Sound effects': ['Effets sonores', 'Effetti sonori', 'Soundeffekte', 'Efectos de sonido', '音效', '効果音', '효과음', 'Efeitos sonoros'],
  'Left mouse button': ['Clic gauche', 'Tasto sinistro', 'Linke Maustaste', 'Clic izquierdo', '鼠标左键', '左クリック', '마우스 왼쪽', 'Botão esquerdo'],
  'Right mouse button': ['Clic droit', 'Tasto destro', 'Rechte Maustaste', 'Clic derecho', '鼠标右键', '右クリック', '마우스 오른쪽', 'Botão direito'],
  'Middle mouse button': ['Clic molette', 'Tasto centrale', 'Mittlere Maustaste', 'Clic central', '鼠标中键', '中クリック', '마우스 가운데', 'Botão do meio'],
  'Aim': ['Viser', 'Mira', 'Zielen', 'Apuntar', '瞄准', '狙う', '조준', 'Mirar'],
  'Cancel aim': ['Annuler la visée', 'Annulla mira', 'Zielen abbrechen', 'Cancelar puntería', '取消瞄准', '狙いをキャンセル', '조준 취소', 'Cancelar mira'],
  'Not set': ['Non défini', 'Non impostato', 'Nicht belegt', 'Sin asignar', '未设置', '未設定', '설정 안 됨', 'Não definido'],
  'Press any key…': ['Appuie sur une touche…', 'Premi un tasto…', 'Beliebige Taste drücken…', 'Pulsa cualquier tecla…', '请按任意键…', 'キーを押してください…', '아무 키나 누르세요…', 'Pressione qualquer tecla…'],
  'Mouse button 4': ['Bouton souris 4', 'Tasto mouse 4', 'Maustaste 4', 'Botón del ratón 4', '鼠标按键 4', 'マウスボタン4', '마우스 버튼 4', 'Botão do mouse 4'],
  'Mouse button 5': ['Bouton souris 5', 'Tasto mouse 5', 'Maustaste 5', 'Botón del ratón 5', '鼠标按键 5', 'マウスボタン5', '마우스 버튼 5', 'Botão do mouse 5'],
  'Click a binding, then press any key or mouse button. Esc stops. Hold Aim to aim, let go to flip. Touch and controllers always work.': ['Clique sur une touche, puis appuie sur une touche ou un bouton de souris. Échap annule. Maintiens Viser pour viser, relâche pour sauter. Le tactile et la manette marchent toujours.', 'Clicca un comando, poi premi un tasto o un pulsante del mouse. Esc annulla. Tieni premuto Mira per mirare, rilascia per saltare. Touch e controller funzionano sempre.', 'Klicke eine Belegung an und drücke dann eine Taste oder Maustaste. Esc bricht ab. Halte Zielen zum Zielen, lass los zum Flippen. Touch und Controller gehen immer.', 'Haz clic en un control y pulsa una tecla o botón del ratón. Esc cancela. Mantén Apuntar para apuntar y suelta para saltar. Táctil y mando siempre funcionan.', '点击一个按键设置，然后按任意键或鼠标键。Esc 取消。按住瞄准键瞄准，松开即翻转。触屏和手柄始终可用。', '割り当てをクリックして、キーかマウスボタンを押します。Escで中止。狙うを押して狙い、離してフリップ。タッチとコントローラーは常に使えます。', '설정을 클릭한 뒤 키나 마우스 버튼을 누르세요. Esc로 취소. 조준을 누르고 있다가 떼면 뒤집습니다. 터치와 컨트롤러는 항상 작동합니다.', 'Clique em um comando e pressione uma tecla ou botão do mouse. Esc cancela. Segure Mirar para mirar e solte para saltar. Toque e controle sempre funcionam.'],
  'Recenter mouse after flip': ['Recentrer la souris après le saut', 'Ricentra il mouse dopo il salto', 'Maus nach dem Flip zurücksetzen', 'Recentrar el ratón tras saltar', '翻转后鼠标回位', 'フリップ後にマウスを戻す', '뒤집은 후 마우스 원위치', 'Recentralizar o mouse após saltar'],
  'The cursor stays where you started aiming, so the next flip is ready without moving the mouse back.': ['Le curseur reste là où tu as commencé à viser : le saut suivant est prêt sans ramener la souris.', 'Il cursore resta dove hai iniziato a mirare, così il salto successivo è pronto senza riportare indietro il mouse.', 'Der Cursor bleibt, wo du mit dem Zielen begonnen hast, so ist der nächste Flip bereit, ohne die Maus zurückzuschieben.', 'El cursor se queda donde empezaste a apuntar, así el siguiente salto está listo sin mover el ratón de vuelta.', '光标会停在开始瞄准的位置，无需把鼠标移回即可进行下一次翻转。', 'カーソルは狙い始めた位置に留まるので、マウスを戻さずに次のフリップができます。', '커서가 조준을 시작한 위치에 머물러, 마우스를 되돌리지 않고 바로 다음 뒤집기를 할 수 있습니다.', 'O cursor fica onde você começou a mirar, então o próximo salto está pronto sem trazer o mouse de volta.'],
  'The secure leaderboard is temporarily unavailable.': ['Le classement sécurisé est indisponible.', 'La classifica sicura non è disponibile.', 'Die Bestenliste ist vorübergehend nicht verfügbar.', 'La clasificación no está disponible.', '排行榜暂时不可用。', 'ランキングは一時的に利用できません。', '순위표를 일시적으로 사용할 수 없습니다.', 'O placar está indisponível no momento.'],
  'Endless': ['Infini', 'Infinito', 'Endlos', 'Infinito', '无尽', 'エンドレス', '무한', 'Infinito'],
  'No distances recorded yet.': ['Aucune distance enregistrée.', 'Nessuna distanza registrata.', 'Noch keine Distanzen.', 'Aún no hay distancias.', '暂无记录。', 'まだ記録がありません。', '아직 기록이 없습니다.', 'Nenhuma distância registrada.'],
  'New best!': ['Nouveau record !', 'Nuovo record!', 'Neuer Rekord!', '¡Nuevo récord!', '新纪录！', '新記録！', '신기록!', 'Novo recorde!'],
  'No times recorded yet.': ['Aucun temps enregistré.', 'Nessun tempo registrato.', 'Noch keine Zeiten.', 'Aún no hay tiempos.', '暂无记录。', 'まだ記録がありません。', '아직 기록이 없습니다.', 'Nenhum tempo registrado.'],
  'Global': ['Mondial', 'Globale', 'Global', 'Global', '全球', 'グローバル', '전체', 'Global'],
  'Cloud leaderboard': ['Classement en ligne', 'Classifica online', 'Online-Bestenliste', 'Clasificación en línea', '云端排行榜', 'オンラインランキング', '온라인 순위표', 'Placar online'],
  'Secure leaderboard unavailable': ['Classement indisponible', 'Classifica non disponibile', 'Bestenliste nicht verfügbar', 'Clasificación no disponible', '排行榜不可用', 'ランキング利用不可', '순위표 사용 불가', 'Placar indisponível'],
  'Local': ['Local', 'Locale', 'Lokal', 'Local', '本地', 'ローカル', '로컬', 'Local'],
  'This device': ['Cet appareil', 'Questo dispositivo', 'Dieses Gerät', 'Este dispositivo', '本设备', 'この端末', '이 기기', 'Este dispositivo'],
  'Press anywhere, drag to aim, then release to flip!': ['Appuyez, glissez pour viser, puis relâchez !', 'Premi, trascina per mirare e rilascia!', 'Drücken, ziehen zum Zielen, loslassen zum Flippen!', '¡Pulsa, arrastra para apuntar y suelta!', '按住任意位置拖动瞄准，松开即可翻转！', 'どこでも押してドラッグで狙い、離してフリップ！', '아무 곳이나 눌러 드래그로 조준하고 놓으세요!', 'Toque, arraste para mirar e solte!'],
  'Tap to fire the toaster!': ['Touchez pour lancer le grille-pain !', 'Tocca per sparare il tostapane!', 'Tippen, um den Toaster abzufeuern!', '¡Toca para disparar la tostadora!', '点击发射烤面包机！', 'タップでトースターを発射！', '탭해서 토스터를 발사하세요!', 'Toque para disparar a torradeira!'],
  'Tap to shoot the toast': ['Touchez pour lancer le toast', 'Tocca per lanciare il toast', 'Tippen, um den Toast zu schießen', 'Toca para lanzar la tostada', '点击发射吐司', 'タップでトーストを発射', '탭해서 토스트를 쏘세요', 'Toque para lançar a torrada'],
  'Press anywhere to start aiming': ['Appuyez n’importe où pour viser', 'Premi ovunque per mirare', 'Irgendwo drücken zum Zielen', 'Pulsa en cualquier lugar para apuntar', '按任意位置开始瞄准', 'どこでも押して狙いを開始', '아무 곳이나 눌러 조준 시작', 'Toque em qualquer lugar para mirar'],
  'Pull back from the toast': ['Tirez en arrière depuis le toast', 'Tira indietro dal toast', 'Vom Toast zurückziehen', 'Tira hacia atrás desde la tostada', '从吐司向后拉', 'トーストから後ろに引く', '토스트에서 뒤로 당기세요', 'Puxe para trás a partir da torrada'],
  'Drag to set angle': ['Glissez pour l’angle', 'Trascina per l’angolo', 'Ziehen für den Winkel', 'Arrastra para el ángulo', '拖动设定角度', 'ドラッグで角度を設定', '드래그로 각도 설정', 'Arraste para o ângulo'],
  'and power with distance': ['et la distance pour la puissance', 'e la distanza per la potenza', 'und Abstand für die Kraft', 'y la distancia para la fuerza', '距离决定力度', '距離でパワーを調整', '거리로 힘 조절', 'e a distância para a força'],
  'Aim with angle': ['Visez avec l’angle', 'Mira con l’angolo', 'Mit dem Winkel zielen', 'Apunta con el ángulo', '用角度瞄准', '角度で狙う', '각도로 조준', 'Mire com o ângulo'],
  'set power with distance': ['réglez la puissance avec la distance', 'regola la potenza con la distanza', 'Kraft über den Abstand', 'ajusta la fuerza con la distancia', '用距离控制力度', '距離でパワーを調整', '거리로 힘 조절', 'ajuste a força com a distância'],
  'And repeat!': ['Et recommencez !', 'E ripeti!', 'Und wiederholen!', '¡Y repite!', '重复即可！', 'くり返そう！', '반복하세요!', 'E repita!'],
  'This is the goal toaster': ['Voici le grille-pain d’arrivée', 'Questo è il tostapane finale', 'Das ist der Ziel-Toaster', 'Esta es la tostadora meta', '这是终点烤面包机', 'これがゴールのトースター', '여기가 목표 토스터예요', 'Esta é a torradeira final'],
  'Great flip! Your time and toast quality are shown here.': ['Joli flip ! Votre temps et la qualité du toast sont ici.', 'Ottimo flip! Qui vedi tempo e qualità del toast.', 'Toller Flip! Hier siehst du Zeit und Toastqualität.', '¡Gran salto! Aquí ves tu tiempo y la calidad.', '翻得好！这里显示你的时间和吐司品质。', 'ナイスフリップ！タイムとトースト品質はここに表示されます。', '멋진 플립! 시간과 토스트 품질이 여기 표시돼요.', 'Ótimo giro! Seu tempo e a qualidade aparecem aqui.'],
  'Crumbs are your currency. Spend them in the Shop — have fun flipping!': ['Les miettes sont votre monnaie. Dépensez-les à la boutique !', 'Le briciole sono la tua valuta. Spendile nel negozio!', 'Krümel sind deine Währung. Gib sie im Shop aus!', 'Las migas son tu moneda. ¡Gástalas en la tienda!', '面包屑是你的货币，去商店花掉吧——玩得开心！', 'クラムは通貨です。ショップで使おう！', '부스러기는 화폐예요. 상점에서 사용하세요!', 'Migalhas são sua moeda. Gaste na loja!'],
  'SURVIVE THE SAW WAVES': ['SURVIVEZ AUX VAGUES DE SCIES', 'SOPRAVVIVI ALLE ONDATE DI SEGHE', 'ÜBERLEBE DIE SÄGEWELLEN', 'SOBREVIVE A LAS OLEADAS DE SIERRAS', '在锯片浪潮中存活', 'ノコギリの波を生き延びろ', '톱날 웨이브에서 살아남으세요', 'SOBREVIVA ÀS ONDAS DE SERRAS'],
  'ROOM CLEAR — REACH THE TOASTER': ['SALLE TERMINÉE — ATTEIGNEZ LE GRILLE-PAIN', 'STANZA SUPERATA — RAGGIUNGI IL TOSTAPANE', 'RAUM GESCHAFFT — ZUM TOASTER', 'SALA SUPERADA — LLEGA A LA TOSTADORA', '房间已清空——前往烤面包机', 'クリア！トースターへ向かえ', '방 클리어 — 토스터로 가세요', 'SALA LIMPA — CHEGUE À TORRADEIRA'],
  'MOVE TO THE OPEN GAP': ['ALLEZ VERS L’OUVERTURE', 'VAI NEL VARCO LIBERO', 'GEH ZUR LÜCKE', 'VE AL HUECO LIBRE', '移动到空隙处', '安全地帯へ移動', '빈 틈으로 이동하세요', 'VÁ PARA A BRECHA'],
  'SAWS DROPPING — HOLD THE OPEN GAP': ['LES SCIES TOMBENT — RESTEZ DANS L’OUVERTURE', 'LE SEGHE CADONO — RESTA NEL VARCO', 'SÄGEN FALLEN — BLEIB IN DER LÜCKE', 'CAEN SIERRAS — QUÉDATE EN EL HUECO', '锯片落下——守住空隙', 'ノコギリ落下中—安全地帯を守れ', '톱날 낙하 — 빈 틈을 지키세요', 'SERRAS CAINDO — FIQUE NA BRECHA'],
  'NEXT WAVE SOON': ['PROCHAINE VAGUE BIENTÔT', 'PROSSIMA ONDATA A BREVE', 'NÄCHSTE WELLE GLEICH', 'PRÓXIMA OLEADA PRONTO', '下一波即将到来', 'まもなく次の波', '곧 다음 웨이브', 'PRÓXIMA ONDA EM BREVE'],
  'Player levels': ['Niveaux des joueurs', 'Livelli dei giocatori', 'Spieler-Level', 'Niveles de jugadores', '玩家关卡', 'プレイヤーレベル', '플레이어 레벨', 'Fases dos jogadores'],
  'Build your own levels and share them, or play levels made by other players.': ['Créez vos niveaux et partagez-les, ou jouez à ceux des autres.', 'Crea i tuoi livelli e condividili, o gioca quelli degli altri.', 'Baue eigene Level und teile sie, oder spiele Level anderer Spieler.', 'Crea tus niveles y compártelos, o juega los de otros jugadores.', '制作并分享你的关卡，或游玩其他玩家的关卡。', '自分のレベルを作って共有したり、他のプレイヤーのレベルを遊んだりしよう。', '레벨을 만들어 공유하거나 다른 플레이어의 레벨을 플레이하세요.', 'Crie e compartilhe suas fases ou jogue as de outros jogadores.'],
  'Level Builder': ['Créateur de niveaux', 'Editor di livelli', 'Level-Baukasten', 'Creador de niveles', '关卡编辑器', 'レベルビルダー', '레벨 빌더', 'Criador de fases'],
  'Community Levels': ['Niveaux de la communauté', 'Livelli della community', 'Community-Level', 'Niveles de la comunidad', '社区关卡', 'コミュニティレベル', '커뮤니티 레벨', 'Fases da comunidade'],
  'Community Level': ['Niveau de la communauté', 'Livello della community', 'Community-Level', 'Nivel de la comunidad', '社区关卡', 'コミュニティレベル', '커뮤니티 레벨', 'Fase da comunidade'],
  '+ New level': ['+ Nouveau niveau', '+ Nuovo livello', '+ Neues Level', '+ Nuevo nivel', '+ 新关卡', '+ 新しいレベル', '+ 새 레벨', '+ Nova fase'],
  'Edit': ['Modifier', 'Modifica', 'Bearbeiten', 'Editar', '编辑', '編集', '편집', 'Editar'],
  'Copy ID': ['Copier l’ID', 'Copia ID', 'ID kopieren', 'Copiar ID', '复制 ID', 'IDをコピー', 'ID 복사', 'Copiar ID'],
  'Open': ['Ouvrir', 'Apri', 'Öffnen', 'Abrir', '打开', '開く', '열기', 'Abrir'],
  'Enter a level ID from a friend': ['Entrez l’ID d’un niveau', 'Inserisci l’ID di un livello', 'Level-ID eines Freundes eingeben', 'Introduce el ID de un nivel', '输入好友的关卡 ID', 'フレンドのレベルIDを入力', '친구의 레벨 ID 입력', 'Digite o ID de uma fase'],
  'Copied!': ['Copié !', 'Copiato!', 'Kopiert!', '¡Copiado!', '已复制！', 'コピーしました！', '복사됨!', 'Copiado!'],
  'Publish': ['Publier', 'Pubblica', 'Veröffentlichen', 'Publicar', '发布', '公開', '게시', 'Publicar'],
  'Unpublish': ['Retirer', 'Ritira', 'Zurückziehen', 'Retirar', '取消发布', '公開停止', '게시 취소', 'Despublicar'],
  'Upload changes': ['Envoyer les changements', 'Carica modifiche', 'Änderungen hochladen', 'Subir cambios', '上传修改', '変更をアップロード', '변경 사항 업로드', 'Enviar alterações'],
  'Delete': ['Supprimer', 'Elimina', 'Löschen', 'Eliminar', '删除', '削除', '삭제', 'Excluir'],
  '▶ Play': ['▶ Jouer', '▶ Gioca', '▶ Spielen', '▶ Jugar', '▶ 开始', '▶ プレイ', '▶ 플레이', '▶ Jogar'],
  'Newest': ['Plus récents', 'Più recenti', 'Neueste', 'Más nuevos', '最新', '新着', '최신', 'Mais novas'],
  'Most liked': ['Les plus aimés', 'Più apprezzati', 'Beliebteste', 'Más gustados', '最受欢迎', '人気', '인기순', 'Mais curtidas'],
  '◀ Previous': ['◀ Précédent', '◀ Precedente', '◀ Zurück', '◀ Anterior', '◀ 上一页', '◀ 前へ', '◀ 이전', '◀ Anterior'],
  'Next ▶': ['Suivant ▶', 'Avanti ▶', 'Weiter ▶', 'Siguiente ▶', '下一页 ▶', '次へ ▶', '다음 ▶', 'Próxima ▶'],
  '♡ Like': ['♡ J’aime', '♡ Mi piace', '♡ Gefällt mir', '♡ Me gusta', '♡ 点赞', '♡ いいね', '♡ 좋아요', '♡ Curtir'],
  '♥ Liked': ['♥ Aimé', '♥ Ti piace', '♥ Gefällt dir', '♥ Te gusta', '♥ 已点赞', '♥ いいね済み', '♥ 좋아요 함', '♥ Curtido'],
  'Report': ['Signaler', 'Segnala', 'Melden', 'Reportar', '举报', '報告', '신고', 'Denunciar'],
  'Level cleared!': ['Niveau réussi !', 'Livello completato!', 'Level geschafft!', '¡Nivel superado!', '关卡通过！', 'レベルクリア！', '레벨 클리어!', 'Fase concluída!'],
  'Cleared! You can publish this level now.': ['Réussi ! Vous pouvez publier ce niveau.', 'Completato! Ora puoi pubblicare questo livello.', 'Geschafft! Du kannst das Level jetzt veröffentlichen.', '¡Superado! Ya puedes publicar este nivel.', '已通过！现在可以发布此关卡。', 'クリア！このレベルを公開できます。', '클리어! 이제 이 레벨을 게시할 수 있어요.', 'Concluída! Agora você pode publicar esta fase.'],
  'Level cleared! You can like it now.': ['Niveau réussi ! Vous pouvez l’aimer.', 'Livello completato! Ora puoi mettere mi piace.', 'Level geschafft! Jetzt kannst du es liken.', '¡Nivel superado! Ya puedes darle me gusta.', '关卡通过！现在可以点赞了。', 'レベルクリア！いいねできます。', '레벨 클리어! 이제 좋아요를 누를 수 있어요.', 'Fase concluída! Agora você pode curtir.'],
  'Not cleared yet': ['Pas encore réussi', 'Non ancora completato', 'Noch nicht geschafft', 'Aún sin superar', '尚未通过', '未クリア', '아직 클리어 안 함', 'Ainda não concluída'],
  '◀ Back': ['◀ Retour', '◀ Indietro', '◀ Zurück', '◀ Atrás', '◀ 返回', '◀ 戻る', '◀ 뒤로', '◀ Voltar'],
  '↶ Undo': ['↶ Annuler', '↶ Annulla', '↶ Rückgängig', '↶ Deshacer', '↶ 撤销', '↶ 元に戻す', '↶ 실행 취소', '↶ Desfazer'],
  '↷ Redo': ['↷ Rétablir', '↷ Ripeti', '↷ Wiederholen', '↷ Rehacer', '↷ 重做', '↷ やり直す', '↷ 다시 실행', '↷ Refazer'],
  '▶ Test level': ['▶ Tester', '▶ Prova livello', '▶ Level testen', '▶ Probar nivel', '▶ 测试关卡', '▶ テストプレイ', '▶ 레벨 테스트', '▶ Testar fase'],
  'Length': ['Longueur', 'Lunghezza', 'Länge', 'Longitud', '长度', '長さ', '길이', 'Comprimento'],
  'Move': ['Déplacer', 'Sposta', 'Bewegen', 'Mover', '移动', '移動', '이동', 'Mover'],
  'Erase': ['Effacer', 'Cancella', 'Radieren', 'Borrar', '擦除', '消す', '지우기', 'Apagar'],
  'Shelf': ['Étagère', 'Mensola', 'Regal', 'Estante', '架子', '棚', '선반', 'Prateleira'],
  'Stove': ['Plaque', 'Fornello', 'Herd', 'Fogón', '炉灶', 'コンロ', '레인지', 'Fogão'],
  'Stove (cold first)': ['Plaque (froide d’abord)', 'Fornello (prima freddo)', 'Herd (erst kalt)', 'Fogón (frío primero)', '炉灶（先冷）', 'コンロ（最初は冷）', '레인지 (먼저 꺼짐)', 'Fogão (frio primeiro)'],
  'Plate': ['Assiette', 'Piatto', 'Teller', 'Plato', '盘子', '皿', '접시', 'Prato'],
  'Butter': ['Beurre', 'Burro', 'Butter', 'Mantequilla', '黄油', 'バター', '버터', 'Manteiga'],
  'Wardrobe': ['Armoire', 'Armadio', 'Schrank', 'Armario', '柜子', 'タンス', '옷장', 'Armário'],
  'Honey wall': ['Mur de miel', 'Muro di miele', 'Honigwand', 'Muro de miel', '蜂蜜墙', 'はちみつの壁', '꿀 벽', 'Parede de mel'],
  'Jelly': ['Gelée', 'Gelatina', 'Wackelpudding', 'Gelatina', '果冻', 'ゼリー', '젤리', 'Gelatina'],
  'Drawer': ['Tiroir', 'Cassetto', 'Schublade', 'Cajón', '抽屉', '引き出し', '서랍', 'Gaveta'],
  'Fork': ['Fourchette', 'Forchetta', 'Gabel', 'Tenedor', '叉子', 'フォーク', '포크', 'Garfo'],
  'Saw': ['Scie', 'Sega', 'Säge', 'Sierra', '锯片', 'ノコギリ', '톱날', 'Serra'],
  'Start': ['Départ', 'Partenza', 'Start', 'Inicio', '起点', 'スタート', '시작', 'Início'],
  'Toaster': ['Grille-pain', 'Tostapane', 'Toaster', 'Tostadora', '烤面包机', 'トースター', '토스터', 'Torradeira'],
  'Press A / ✕ to fire the toaster!': ['Appuyez sur A / ✕ pour lancer le grille-pain !', 'Premi A / ✕ per sparare il tostapane!', 'Drücke A / ✕, um den Toaster abzufeuern!', '¡Pulsa A / ✕ para disparar la tostadora!', '按 A / ✕ 发射烤面包机！', 'A / ✕ でトースターを発射！', 'A / ✕ 를 눌러 토스터를 발사하세요!', 'Aperte A / ✕ para disparar a torradeira!'],
  'Press A / ✕ to shoot the toast': ['Appuyez sur A / ✕ pour lancer le toast', 'Premi A / ✕ per lanciare il toast', 'Drücke A / ✕, um den Toast abzufeuern', 'Pulsa A / ✕ para lanzar la tostada', '按 A / ✕ 发射吐司', 'A / ✕ でトーストを発射', 'A / ✕ 를 눌러 토스트를 발사하세요', 'Aperte A / ✕ para lançar a torrada'],
  'Aim with the left stick': ['Visez avec le stick gauche', 'Mira con lo stick sinistro', 'Ziele mit dem linken Stick', 'Apunta con el stick izquierdo', '用左摇杆瞄准', '左スティックで狙う', '왼쪽 스틱으로 조준하세요', 'Mire com o analógico esquerdo'],
  'Tilt further for more power': ['Inclinez plus pour plus de puissance', 'Inclina di più per più potenza', 'Weiter neigen für mehr Kraft', 'Inclina más para más potencia', '推得越远力量越大', '大きく倒すほど強くなる', '더 기울일수록 힘이 세져요', 'Incline mais para ter mais força'],
  'Press A / ✕ to flip': ['Appuyez sur A / ✕ pour sauter', 'Premi A / ✕ per saltare', 'Drücke A / ✕ zum Flippen', 'Pulsa A / ✕ para saltar', '按 A / ✕ 翻转', 'A / ✕ でフリップ', 'A / ✕ 를 눌러 뒤집으세요', 'Aperte A / ✕ para pular'],
  'Top times': ['Meilleurs temps', 'Tempi migliori', 'Bestzeiten', 'Mejores tiempos', '最佳时间', 'トップタイム', '최고 기록', 'Melhores tempos'],
  'No times yet. Be the first!': ['Aucun temps pour l’instant. Soyez le premier !', 'Ancora nessun tempo. Sii il primo!', 'Noch keine Zeiten. Sei der Erste!', 'Aún no hay tiempos. ¡Sé el primero!', '还没有记录，来当第一个吧！', 'まだ記録がありません。一番乗りしよう！', '아직 기록이 없어요. 첫 번째가 되어 보세요!', 'Nenhum tempo ainda. Seja o primeiro!'],
  'New': ['Nouveau', 'Nuovo', 'Neu', 'Nuevo', '新关卡', '新着', '신규', 'Novo'],
  'Easy': ['Facile', 'Facile', 'Leicht', 'Fácil', '简单', 'やさしい', '쉬움', 'Fácil'],
  'Medium': ['Moyen', 'Medio', 'Mittel', 'Medio', '中等', 'ふつう', '보통', 'Médio'],
  'Hard': ['Difficile', 'Difficile', 'Schwer', 'Difícil', '困难', 'むずかしい', '어려움', 'Difícil'],
  'Very hard': ['Très difficile', 'Molto difficile', 'Sehr schwer', 'Muy difícil', '非常困难', 'とてもむずかしい', '매우 어려움', 'Muito difícil'],
  'not enough players yet': ['pas encore assez de joueurs', 'ancora pochi giocatori', 'noch zu wenige Spieler', 'aún pocos jugadores', '玩家还不够多', 'まだプレイヤーが少ない', '아직 플레이어가 적어요', 'ainda poucos jogadores'],
  'Leaderboard unavailable': ['Classement indisponible', 'Classifica non disponibile', 'Bestenliste nicht verfügbar', 'Clasificación no disponible', '排行榜不可用', 'ランキングを利用できません', '순위표를 사용할 수 없음', 'Ranking indisponível'],
  'Playtest complete · no progress recorded':['Test terminé · aucune progression', 'Test completato · nessun progresso salvato', 'Testlauf beendet · kein Fortschritt', 'Prueba completa · sin progreso', '试玩完成 · 未记录进度', 'テストプレイ完了・進行は保存されません', '테스트 완료 · 진행 저장 안 됨', 'Teste concluído · sem progresso'],

  // ---- Toast skins (game.js SHOP_ITEMS) ----
  'Standard Toast': ['Toast standard', 'Toast standard', 'Standard-Toast', 'Tostada estándar', '标准吐司', 'スタンダードトースト', '기본 토스트', 'Torrada padrão'],
  'The trusty original slice.': ['La tranche originale, toujours fiable.', 'La fidata fetta originale.', 'Die bewährte Original-Scheibe.', 'La fiel rebanada original.', '可靠的原味切片。', '頼れるおなじみの一枚。', '믿음직한 오리지널 한 조각.', 'A fatia original de confiança.'],
  'Cool Toast': ['Toast cool', 'Toast figo', 'Cooler Toast', 'Tostada guay', '酷炫吐司', 'クールトースト', '쿨 토스트', 'Torrada estilosa'],
  'A crisp, classic slice with extra style.': ['Une tranche croustillante et classique, avec du style en plus.', 'Una fetta croccante e classica, con stile in più.', 'Eine knusprige, klassische Scheibe mit extra Stil.', 'Una rebanada crujiente y clásica con estilo extra.', '酥脆经典的切片，更有型。', 'カリッと定番、スタイル増しの一枚。', '바삭하고 클래식한, 스타일을 더한 한 조각.', 'Uma fatia crocante e clássica com estilo extra.'],
  'Strawberry Jam & Honey': ['Confiture de fraise et miel', 'Marmellata di fragole e miele', 'Erdbeermarmelade & Honig', 'Mermelada de fresa y miel', '草莓酱配蜂蜜', 'いちごジャム＆はちみつ', '딸기잼 & 꿀', 'Geleia de morango e mel'],
  'Sweet strawberry jam with a golden honey drizzle.': ['Douce confiture de fraise avec un filet de miel doré.', 'Dolce marmellata di fragole con un filo di miele dorato.', 'Süße Erdbeermarmelade mit einem Schuss goldenem Honig.', 'Dulce mermelada de fresa con un chorrito de miel dorada.', '香甜草莓酱，淋上金色蜂蜜。', '甘いいちごジャムに黄金のはちみつをひとたらし。', '달콤한 딸기잼에 황금빛 꿀을 살짝.', 'Geleia de morango doce com um fio de mel dourado.'],
  'Cheese Toast': ['Toast au fromage', 'Toast al formaggio', 'Käsetoast', 'Tostada con queso', '芝士吐司', 'チーズトースト', '치즈 토스트', 'Torrada com queijo'],
  'Melted, golden cheese on every flip.': ['Du fromage doré et fondu à chaque saut.', 'Formaggio fuso e dorato a ogni salto.', 'Geschmolzener, goldener Käse bei jedem Flip.', 'Queso dorado y fundido en cada salto.', '每次翻转都带着金黄融化的芝士。', 'フリップのたびにとろける黄金のチーズ。', '뒤집을 때마다 녹아내리는 황금빛 치즈.', 'Queijo dourado e derretido a cada salto.'],
  'Jam Toast': ['Toast à la confiture', 'Toast alla marmellata', 'Marmeladentoast', 'Tostada con mermelada', '果酱吐司', 'ジャムトースト', '잼 토스트', 'Torrada com geleia'],
  'A glossy berry-red spread for your parkour run.': ['Une tartinade rouge baie bien brillante pour votre parcours.', 'Una crema rosso bacca lucida per il tuo percorso.', 'Ein glänzender beerenroter Aufstrich für deinen Parkour-Lauf.', 'Una untada brillante rojo baya para tu recorrido.', '亮晶晶的莓果红酱，陪你跑酷。', 'パルクールのお供に、つやつやベリー色のスプレッド。', '파쿠르를 위한 반짝이는 베리색 스프레드.', 'Uma camada brilhante vermelho-frutas para seu percurso.'],
  'Chocolate Creme Toast': ['Toast à la crème de chocolat', 'Toast alla crema di cioccolato', 'Schokocreme-Toast', 'Tostada con crema de chocolate', '巧克力酱吐司', 'チョコクリームトースト', '초코 크림 토스트', 'Torrada com creme de chocolate'],
  'Smooth, rich chocolate creme goodness.': ['Une crème de chocolat douce et généreuse.', 'Crema di cioccolato liscia e golosa.', 'Cremige, reichhaltige Schokocreme.', 'Crema de chocolate suave y deliciosa.', '顺滑浓郁的巧克力酱。', 'なめらかで濃厚なチョコクリーム。', '부드럽고 진한 초코 크림.', 'Creme de chocolate macio e cremoso.'],
  'Salami Toast': ['Toast au salami', 'Toast al salame', 'Salamitoast', 'Tostada con salami', '萨拉米吐司', 'サラミトースト', '살라미 토스트', 'Torrada com salame'],
  'Savory salami topping for a bold, crispy flip.': ['Une garniture de salami savoureuse pour un saut audacieux et croustillant.', 'Salame saporito per un salto deciso e croccante.', 'Herzhafte Salami für einen mutigen, knusprigen Flip.', 'Salami sabroso para un salto audaz y crujiente.', '咸香萨拉米，翻得大胆又酥脆。', '香ばしいサラミで大胆にカリッとフリップ。', '짭짤한 살라미로 대담하고 바삭하게 뒤집기.', 'Salame saboroso para um salto ousado e crocante.'],
  'Honey Toast': ['Toast au miel', 'Toast al miele', 'Honigtoast', 'Tostada con miel', '蜂蜜吐司', 'はちみつトースト', '꿀 토스트', 'Torrada com mel'],
  'Golden honey glaze with a warm, sweet finish.': ['Un glaçage au miel doré, chaud et sucré.', 'Glassa di miele dorata dal finale caldo e dolce.', 'Goldene Honigglasur mit warmem, süßem Abgang.', 'Glaseado de miel dorada con un final cálido y dulce.', '金黄蜂蜜糖霜，温暖香甜。', '黄金のはちみつがけ、あたたかく甘い余韻。', '따뜻하고 달콤한 황금빛 꿀 코팅.', 'Cobertura de mel dourado com final doce e quentinho.'],
  'Pink Toast': ['Toast rose', 'Toast rosa', 'Rosa Toast', 'Tostada rosa', '粉色吐司', 'ピンクトースト', '핑크 토스트', 'Torrada rosa'],
  'A rosy, playful slice for a bright parkour run.': ['Une tranche rose et espiègle pour un parcours lumineux.', 'Una fetta rosa e giocosa per un percorso luminoso.', 'Eine rosige, verspielte Scheibe für einen fröhlichen Parkour-Lauf.', 'Una rebanada rosada y juguetona para un recorrido alegre.', '粉嫩俏皮的切片，让跑酷更明亮。', '明るいパルクールにぴったりの、ばら色のおちゃめな一枚。', '밝은 파쿠르를 위한 장밋빛 장난꾸러기 한 조각.', 'Uma fatia rosada e divertida para um percurso alegre.'],
  'Qualle Toast': ['Toast Qualle', 'Toast Qualle', 'Qualle-Toast', 'Tostada Qualle', 'Qualle 吐司', 'クヴァレトースト', '크발레 토스트', 'Torrada Qualle'],
  'A glossy pink-glazed slice with a dreamy berry shimmer.': ['Une tranche au glaçage rose brillant, aux reflets de baies.', 'Una fetta con glassa rosa lucida e un sognante luccichio di bacche.', 'Eine glänzend rosa glasierte Scheibe mit verträumtem Beerenschimmer.', 'Una rebanada con glaseado rosa brillante y un brillo de bayas de ensueño.', '亮粉糖霜切片，闪着梦幻莓果光泽。', 'つやつやピンクのグレーズに、夢のようなベリーのきらめき。', '반짝이는 핑크 글레이즈에 몽환적인 베리 광택.', 'Uma fatia com cobertura rosa brilhante e um brilho de frutas de sonho.'],
  'Fried Egg Toast': ['Toast à l’œuf au plat', 'Toast con uovo fritto', 'Spiegelei-Toast', 'Tostada con huevo frito', '煎蛋吐司', '目玉焼きトースト', '계란프라이 토스트', 'Torrada com ovo frito'],
  'A sunny-side-up egg riding along for every flip.': ['Un œuf au plat qui vous accompagne à chaque saut.', 'Un uovo all’occhio di bue che ti accompagna a ogni salto.', 'Ein Spiegelei fährt bei jedem Flip mit.', 'Un huevo frito que te acompaña en cada salto.', '一颗太阳蛋，陪你每一次翻转。', 'フリップのたびに目玉焼きがついてくる。', '뒤집을 때마다 함께하는 서니사이드업 계란.', 'Um ovo frito que acompanha cada salto.'],
  'Mold Toast': ['Toast moisi', 'Toast ammuffito', 'Schimmeltoast', 'Tostada mohosa', '发霉吐司', 'カビトースト', '곰팡이 토스트', 'Torrada mofada'],
  'Left lying around way too long. A fuzzy green finish.': ['Resté trop longtemps à traîner. Une finition verte et duveteuse.', 'Lasciato in giro troppo a lungo. Una finitura verde e pelosa.', 'Viel zu lange liegen geblieben. Ein flauschig grüner Überzug.', 'Se quedó tirada demasiado tiempo. Un acabado verde y peludo.', '放得太久了，长出一层绿色绒毛。', '放置しすぎて、もこもこの緑に。', '너무 오래 방치했어요. 보송보송한 초록빛.', 'Ficou largada tempo demais. Um acabamento verde e felpudo.'],
  'Doodly Eyes': ['Yeux gribouillés', 'Occhi scarabocchiati', 'Kritzelaugen', 'Ojos garabateados', '涂鸦眼', 'らくがきおめめ', '낙서 눈', 'Olhos rabiscados'],
  'A goofy, hand-drawn-eyed slice ready for a flip.': ['Une tranche rigolote aux yeux dessinés à la main, prête à sauter.', 'Una fetta buffa con occhi disegnati a mano, pronta a saltare.', 'Eine alberne Scheibe mit handgemalten Augen, bereit zum Flip.', 'Una rebanada graciosa con ojos dibujados a mano, lista para saltar.', '手绘大眼的搞怪切片，随时准备翻转。', '手描きの目がまぬけな、フリップ準備OKの一枚。', '손으로 그린 눈의 엉뚱한 한 조각, 뒤집을 준비 완료.', 'Uma fatia boba com olhos desenhados à mão, pronta para saltar.'],
  'Niruki Toast': ['Toast Niruki', 'Toast Niruki', 'Niruki-Toast', 'Tostada Niruki', 'Niruki 吐司', 'ニルキトースト', '니루키 토스트', 'Torrada Niruki'],
  'A legendary custom slice for your collection.': ['Une tranche personnalisée légendaire pour votre collection.', 'Una fetta personalizzata leggendaria per la tua collezione.', 'Eine legendäre Sonder-Scheibe für deine Sammlung.', 'Una rebanada personalizada legendaria para tu colección.', '可加入收藏的传说级定制切片。', 'コレクションに加わる伝説の特製の一枚。', '컬렉션을 위한 전설의 커스텀 한 조각.', 'Uma fatia personalizada lendária para sua coleção.'],
  'Lonos Toast': ['Toast Lonos', 'Toast Lonos', 'Lonos-Toast', 'Tostada Lonos', 'Lonos 吐司', 'ロノストースト', '로노스 토스트', 'Torrada Lonos'],
  "The developer's own slice, spread thick with bright red jam.": ['La tranche du développeur, tartinée d’une épaisse confiture rouge vif.', 'La fetta dello sviluppatore, con uno spesso strato di marmellata rosso vivo.', 'Die eigene Scheibe des Entwicklers, dick mit leuchtend roter Marmelade bestrichen.', 'La rebanada del desarrollador, con una gruesa capa de mermelada rojo vivo.', '开发者专属切片，厚厚涂满鲜红果酱。', '開発者自身の一枚。真っ赤なジャムをたっぷりと。', '개발자의 한 조각, 새빨간 잼을 듬뿍 발랐어요.', 'A fatia do próprio desenvolvedor, com uma camada grossa de geleia vermelha.'],
  'Party Toast': ['Toast de fête', 'Toast festaiolo', 'Party-Toast', 'Tostada de fiesta', '派对吐司', 'パーティートースト', '파티 토스트', 'Torrada de festa'],
  'Party hat on, string under the chin. Let the flipping begin!': ['Chapeau de fête sur la tête, élastique sous le menton. Que les sauts commencent !', 'Cappellino in testa, elastico sotto il mento. Che i salti abbiano inizio!', 'Partyhut auf, Gummiband unters Kinn. Lasst das Flippen beginnen!', 'Gorro de fiesta puesto, cordón bajo la barbilla. ¡Que empiecen los saltos!', '戴上派对帽，系好下巴绳。开始翻转吧！', 'パーティー帽をかぶって、ゴムはあごの下。フリップ開始！', '파티 모자 쓰고 끈은 턱 밑에. 뒤집기 시작!', 'Chapéu de festa na cabeça, elástico no queixo. Que comecem os saltos!'],
  'Burnt Toast': ['Toast brûlé', 'Toast bruciato', 'Verbrannter Toast', 'Tostada quemada', '烤焦吐司', '焦げトースト', '탄 토스트', 'Torrada queimada'],
  'Left in the toaster way too long. Extra crispy.': ['Resté bien trop longtemps dans le grille-pain. Extra croustillant.', 'Rimasto troppo a lungo nel tostapane. Extra croccante.', 'Viel zu lange im Toaster gelassen. Extra knusprig.', 'Se quedó demasiado tiempo en la tostadora. Extra crujiente.', '在烤面包机里待太久了。超级酥脆。', 'トースターに入れっぱなし。カリカリ増し。', '토스터에 너무 오래 두었어요. 엑스트라 바삭.', 'Ficou tempo demais na torradeira. Extra crocante.'],
  // ---- Trails ----
  'Classic Crumbs': ['Miettes classiques', 'Briciole classiche', 'Klassische Krümel', 'Migas clásicas', '经典面包屑', 'クラシッククラム', '클래식 부스러기', 'Migalhas clássicas'],
  'The classic golden crumb trail.': ['La traînée classique de miettes dorées.', 'La classica scia di briciole dorate.', 'Die klassische goldene Krümelspur.', 'La clásica estela de migas doradas.', '经典的金色面包屑拖尾。', 'おなじみ黄金のクラムトレイル。', '클래식한 황금빛 부스러기 트레일.', 'O clássico rastro de migalhas douradas.'],
  'Rainbow Trail': ['Traînée arc-en-ciel', 'Scia arcobaleno', 'Regenbogenspur', 'Estela arcoíris', '彩虹拖尾', 'レインボートレイル', '무지개 트레일', 'Rastro arco-íris'],
  'A colorful rainbow trail that follows every flip.': ['Une traînée arc-en-ciel colorée qui suit chaque saut.', 'Una scia arcobaleno colorata che segue ogni salto.', 'Eine bunte Regenbogenspur, die jedem Flip folgt.', 'Una colorida estela arcoíris que sigue cada salto.', '多彩的彩虹拖尾，追随每一次翻转。', 'フリップのたびに追いかけるカラフルな虹。', '뒤집을 때마다 따라오는 알록달록 무지개.', 'Um rastro colorido de arco-íris que segue cada salto.'],
  'Toast Trail': ['Traînée de toasts', 'Scia di toast', 'Toast-Spur', 'Estela de tostadas', '吐司拖尾', 'トーストトレイル', '토스트 트레일', 'Rastro de torradas'],
  'Tiny toast icons trail behind every daring flip.': ['De petites icônes de toast suivent chaque saut audacieux.', 'Piccole icone di toast seguono ogni salto audace.', 'Winzige Toast-Symbole folgen jedem waghalsigen Flip.', 'Pequeños iconos de tostada siguen cada salto atrevido.', '每次大胆翻转后都拖着小小的吐司图标。', '大胆なフリップのあとに小さなトーストが続く。', '대담하게 뒤집을 때마다 작은 토스트 아이콘이 따라와요.', 'Pequenos ícones de torrada seguem cada salto ousado.'],
  'Bee Trail': ['Traînée d’abeille', 'Scia d’ape', 'Bienenspur', 'Estela de abeja', '蜜蜂拖尾', 'ミツバチトレイル', '꿀벌 트레일', 'Rastro de abelha'],
  'A tiny buzzing bee follows your toast through the kitchen.': ['Une petite abeille bourdonnante suit votre toast dans la cuisine.', 'Una piccola ape ronzante segue il tuo toast per la cucina.', 'Eine kleine summende Biene folgt deinem Toast durch die Küche.', 'Una abejita zumbante sigue a tu tostada por la cocina.', '一只嗡嗡作响的小蜜蜂跟着你的吐司穿过厨房。', '小さなミツバチがブンブンとキッチン中ついてくる。', '작은 꿀벌이 윙윙거리며 부엌 곳곳 토스트를 따라와요.', 'Uma abelhinha zumbindo segue sua torrada pela cozinha.'],
  'Poison Spirals': ['Spirales toxiques', 'Spirali velenose', 'Giftspiralen', 'Espirales venenosas', '毒雾螺旋', 'ポイズンスパイラル', '독 소용돌이', 'Espirais venenosas'],
  'Toxic green swirls bubble up and drift away behind your toast.': ['Des tourbillons verts toxiques bouillonnent et s’envolent derrière votre toast.', 'Vortici verdi tossici ribollono e si allontanano dietro il tuo toast.', 'Giftgrüne Wirbel blubbern hoch und treiben hinter deinem Toast davon.', 'Remolinos verdes tóxicos burbujean y se alejan tras tu tostada.', '剧毒的绿色漩涡在吐司身后冒泡飘散。', '毒々しい緑の渦がぶくぶく湧いて、トーストの後ろに漂う。', '독성 초록 소용돌이가 부글부글 올라와 토스트 뒤로 흩어져요.', 'Redemoinhos verdes tóxicos borbulham e flutuam atrás da sua torrada.'],
  'Poison Cloud': ['Nuage toxique', 'Nube velenosa', 'Giftwolke', 'Nube venenosa', '毒云', 'ポイズンクラウド', '독구름', 'Nuvem venenosa'],
  'Little clouds of poison gas rise from every flip and fade into the air.': ['De petits nuages de gaz toxique s’élèvent à chaque saut et se dissipent dans l’air.', 'Piccole nubi di gas velenoso salgono a ogni salto e svaniscono nell’aria.', 'Kleine Giftgaswolken steigen bei jedem Flip auf und lösen sich in Luft auf.', 'Pequeñas nubes de gas venenoso surgen en cada salto y se desvanecen en el aire.', '每次翻转都会升起小团毒气，随后消散在空中。', 'フリップのたびに毒ガスの小さな雲が立ちのぼり、空気に消える。', '뒤집을 때마다 작은 독가스 구름이 피어올라 사라져요.', 'Pequenas nuvens de gás venenoso sobem a cada salto e somem no ar.'],
  'Cocoa Crumbs': ['Miettes de cacao', 'Briciole al cacao', 'Kakaokrümel', 'Migas de cacao', '可可面包屑', 'ココアクラム', '코코아 부스러기', 'Migalhas de cacau'],
  'Rich chocolatey crumbs for a cozy run.': ['Des miettes bien chocolatées pour une course douillette.', 'Briciole ricche di cioccolato per una corsa accogliente.', 'Schokoladige Krümel für einen gemütlichen Lauf.', 'Migas bien achocolatadas para una carrera acogedora.', '浓郁的巧克力面包屑，温馨一路。', 'ほっこりランに、濃厚チョコのクラム。', '아늑한 질주를 위한 진한 초콜릿 부스러기.', 'Migalhas bem chocolatudas para uma corrida aconchegante.'],
  'Ember Trail': ['Traînée de braises', 'Scia di braci', 'Glutspur', 'Estela de brasas', '余烬拖尾', 'エンバートレイル', '불씨 트레일', 'Rastro de brasas'],
  'A bright, sizzling trail of warm embers.': ['Une traînée vive et crépitante de braises chaudes.', 'Una scia luminosa e sfrigolante di braci calde.', 'Eine helle, zischende Spur warmer Glut.', 'Una estela brillante y chisporroteante de brasas cálidas.', '明亮滋滋作响的温暖余烬拖尾。', 'ジュージュー輝く、あたたかな残り火の軌跡。', '밝고 지글거리는 따뜻한 불씨 트레일.', 'Um rastro brilhante e crepitante de brasas quentes.'],
  'Starlight Trail': ['Traînée d’étoiles', 'Scia stellare', 'Sternenspur', 'Estela estelar', '星光拖尾', 'スターライトトレイル', '별빛 트레일', 'Rastro estelar'],
  'A legendary shimmer of midnight crumbs.': ['Un scintillement légendaire de miettes de minuit.', 'Un luccichio leggendario di briciole di mezzanotte.', 'Ein legendäres Schimmern mitternächtlicher Krümel.', 'Un brillo legendario de migas de medianoche.', '午夜面包屑的传说级闪光。', '真夜中のクラムが放つ伝説のきらめき。', '한밤중 부스러기의 전설적인 반짝임.', 'Um brilho lendário de migalhas da meia-noite.'],
  'Party Confetti': ['Confettis de fête', 'Coriandoli', 'Party-Konfetti', 'Confeti de fiesta', '派对彩纸', 'パーティー紙吹雪', '파티 색종이', 'Confete de festa'],
  'A shower of party confetti follows every flip.': ['Une pluie de confettis suit chaque saut.', 'Una pioggia di coriandoli segue ogni salto.', 'Ein Konfettiregen folgt jedem Flip.', 'Una lluvia de confeti sigue cada salto.', '每次翻转都撒下一阵派对彩纸。', 'フリップのたびに紙吹雪が舞う。', '뒤집을 때마다 색종이가 쏟아져요.', 'Uma chuva de confete segue cada salto.'],
  'Burnt Crumbs': ['Miettes brûlées', 'Briciole bruciate', 'Verbrannte Krümel', 'Migas quemadas', '烤焦面包屑', '焦げクラム', '탄 부스러기', 'Migalhas queimadas'],
  'Charred black crumbs from a toast left in way too long.': ['Des miettes noires carbonisées d’un toast resté bien trop longtemps.', 'Briciole nere carbonizzate di un toast lasciato dentro troppo a lungo.', 'Verkohlte schwarze Krümel von einem viel zu lange getoasteten Toast.', 'Migas negras carbonizadas de una tostada que se quedó demasiado tiempo.', '烤太久的吐司留下的焦黑面包屑。', '焼きすぎたトーストの真っ黒なクラム。', '너무 오래 구운 토스트의 새까만 부스러기.', 'Migalhas pretas carbonizadas de uma torrada que ficou tempo demais.'],
  // ---- Achievements (achievements.js) ----
  'First Flip': ['Premier saut', 'Primo salto', 'Erster Flip', 'Primer salto', '初次翻转', '初フリップ', '첫 뒤집기', 'Primeiro salto'],
  'Flip the toast for the first time.': ['Faites sauter le toast pour la première fois.', 'Fai saltare il toast per la prima volta.', 'Flippe den Toast zum ersten Mal.', 'Haz saltar la tostada por primera vez.', '第一次翻转吐司。', '初めてトーストをフリップする。', '처음으로 토스트를 뒤집으세요.', 'Faça a torrada saltar pela primeira vez.'],
  'Toast Master': ['Maître du toast', 'Maestro del toast', 'Toastmeister', 'Maestro tostador', '吐司大师', 'トーストマスター', '토스트 마스터', 'Mestre da torrada'],
  'Complete the story.': ['Terminez l’histoire.', 'Completa la storia.', 'Schließe die Story ab.', 'Completa la historia.', '通关故事模式。', 'ストーリーをクリアする。', '스토리를 클리어하세요.', 'Conclua a história.'],
  'Extra Crispy': ['Extra croustillant', 'Extra croccante', 'Extra knusprig', 'Extra crujiente', '超级酥脆', 'カリカリ増し', '엑스트라 바삭', 'Extra crocante'],
  'Complete the story on the harder difficulty.': ['Terminez l’histoire dans la difficulté la plus élevée.', 'Completa la storia alla difficoltà più alta.', 'Schließe die Story auf der höheren Schwierigkeit ab.', 'Completa la historia en la dificultad más alta.', '以更高难度通关故事模式。', 'より難しい難易度でストーリーをクリアする。', '더 높은 난이도로 스토리를 클리어하세요.', 'Conclua a história na dificuldade mais alta.'],
  'Baron Buttered': ['Baron beurré', 'Barone imburrato', 'Baron gebuttert', 'Barón untado', '男爵被抹黄油', 'バロン、バター塗り', '버터 바른 남작', 'Barão amanteigado'],
  'Defeat the Brioche Baron.': ['Battez le Baron Brioche.', 'Sconfiggi il Barone Brioche.', 'Besiege den Brioche-Baron.', 'Derrota al Barón Brioche.', '击败布里欧修男爵。', 'ブリオッシュ・バロンを倒す。', '브리오슈 남작을 물리치세요.', 'Derrote o Barão Brioche.'],
  'Bandit Busted': ['Bandit arrêté', 'Bandito arrestato', 'Bandit geschnappt', 'Bandido atrapado', '大盗落网', 'バンディット逮捕', '도적 검거', 'Bandido preso'],
  'Defeat the Baguette Bandit.': ['Battez le Bandit Baguette.', 'Sconfiggi il Bandito Baguette.', 'Besiege den Baguette-Banditen.', 'Derrota al Bandido Baguette.', '击败法棍大盗。', 'バゲット・バンディットを倒す。', '바게트 도적을 물리치세요.', 'Derrote o Bandido Baguete.'],
  'Golem Crumbled': ['Golem émietté', 'Golem sbriciolato', 'Golem zerbröselt', 'Gólem desmigajado', '魔像碎成渣', 'ゴーレム粉砕', '골렘 부스러짐', 'Golem esfarelado'],
  'Defeat the Graubrot Golem.': ['Battez le Golem Graubrot.', 'Sconfiggi il Golem Graubrot.', 'Besiege den Graubrot-Golem.', 'Derrota al Gólem Graubrot.', '击败灰面包魔像。', 'グラウブロート・ゴーレムを倒す。', '그라우브로트 골렘을 물리치세요.', 'Derrote o Golem Graubrot.'],
  'Starter Stopped': ['Levain arrêté', 'Lievito fermato', 'Sauerteig gestoppt', 'Masa madre detenida', '酵头被阻止', 'サワー種ストップ', '발효종 저지', 'Fermento detido'],
  'Defeat the Sauerteig Schamane.': ['Battez le Sauerteig Schamane.', 'Sconfiggi il Sauerteig Schamane.', 'Besiege den Sauerteig-Schamanen.', 'Derrota al Sauerteig Schamane.', '击败酸面团萨满。', 'ザウアータイク・シャーマンを倒す。', '자우어타이크 샤먼을 물리치세요.', 'Derrote o Sauerteig Schamane.'],
  'Panzer Toasted': ['Panzer grillé', 'Panzer tostato', 'Panzer getoastet', 'Panzer tostado', '坦克被烤焦', 'パンツァー、こんがり', '구워진 판처', 'Panzer tostado'],
  'Defeat the Pumpernickel Panzer.': ['Battez le Panzer Pumpernickel.', 'Sconfiggi il Panzer Pumpernickel.', 'Besiege den Pumpernickel-Panzer.', 'Derrota al Panzer Pumpernickel.', '击败黑麦面包坦克。', 'プンパーニッケル・パンツァーを倒す。', '품퍼니켈 판처를 물리치세요.', 'Derrote o Panzer Pumpernickel.'],
  'One and Done': ['D’un seul coup', 'Un colpo e via', 'Ein Flip genügt', 'A la primera', '一发入魂', '一発クリア', '한 번에 끝', 'De primeira'],
  'Complete a level in one flip.': ['Terminez un niveau en un seul saut.', 'Completa un livello con un solo salto.', 'Schaffe ein Level mit einem einzigen Flip.', 'Completa un nivel con un solo salto.', '一次翻转通过一个关卡。', '1回のフリップでレベルをクリアする。', '한 번 뒤집어서 레벨을 클리어하세요.', 'Conclua uma fase com um único salto.'],
  'Leave the toast in the toaster way too long.': ['Laissez le toast bien trop longtemps dans le grille-pain.', 'Lascia il toast nel tostapane troppo a lungo.', 'Lass den Toast viel zu lange im Toaster.', 'Deja la tostada en la tostadora demasiado tiempo.', '把吐司在烤面包机里放太久。', 'トーストをトースターに入れっぱなしにする。', '토스트를 토스터에 너무 오래 두세요.', 'Deixe a torrada na torradeira tempo demais.'],
  'Toast Simulator': ['Simulateur de toast', 'Simulatore di toast', 'Toast-Simulator', 'Simulador de tostada', '吐司模拟器', 'トーストシミュレーター', '토스트 시뮬레이터', 'Simulador de torrada'],
  'Lie around until you grow fuzzy.': ['Restez allongé jusqu’à devenir tout duveteux.', 'Resta lì finché non ti cresce la muffa.', 'Lieg herum, bis du flauschig wirst.', 'Quédate tirada hasta que te salga pelusa.', '一直躺着，直到长出绒毛。', 'もこもこになるまで寝転がる。', '보송보송해질 때까지 누워 있으세요.', 'Fique largada até criar mofo.'],
  'Going Online': ['En ligne', 'Online', 'Ab ins Netz', 'En línea', '走向线上', 'オンラインデビュー', '온라인 데뷔', 'Online'],
  'Post a time to an online leaderboard.': ['Publiez un temps dans un classement en ligne.', 'Pubblica un tempo in una classifica online.', 'Trage eine Zeit in eine Online-Bestenliste ein.', 'Publica un tiempo en una clasificación en línea.', '在在线排行榜上提交一次时间。', 'オンラインランキングにタイムを登録する。', '온라인 순위표에 기록을 올리세요.', 'Registre um tempo em um placar online.'],
  'Spatula Upgrade': ['Spatule améliorée', 'Spatola migliorata', 'Pfannenwender-Upgrade', 'Mejora de espátula', '锅铲升级', 'フライ返しアップグレード', '뒤집개 업그레이드', 'Espátula melhorada'],
  'Unlock a spatula cursor.': ['Débloquez un curseur spatule.', 'Sblocca un cursore spatola.', 'Schalte einen Pfannenwender-Cursor frei.', 'Desbloquea un cursor de espátula.', '解锁一个锅铲光标。', 'フライ返しカーソルを解放する。', '뒤집개 커서를 해금하세요.', 'Desbloqueie um cursor de espátula.'],
  'Friendly Race': ['Course amicale', 'Gara amichevole', 'Freundschaftsrennen', 'Carrera amistosa', '友谊赛', 'フレンドリーレース', '친선 레이스', 'Corrida amistosa'],
  'Finish a race against a friend.': ['Terminez une course contre un ami.', 'Completa una gara contro un amico.', 'Beende ein Rennen gegen einen Freund.', 'Termina una carrera contra un amigo.', '与好友完成一场竞速。', 'フレンドとのレースを完走する。', '친구와의 레이스를 완주하세요.', 'Termine uma corrida contra um amigo.'],
  'Photo Finish': ['Photo-finish', 'Al fotofinish', 'Fotofinish', 'Foto finish', '冲线定胜负', '写真判定', '사진 판정', 'Photo finish'],
  'Win a race against a friend.': ['Gagnez une course contre un ami.', 'Vinci una gara contro un amico.', 'Gewinne ein Rennen gegen einen Freund.', 'Gana una carrera contra un amigo.', '在竞速中战胜好友。', 'フレンドとのレースに勝つ。', '친구와의 레이스에서 이기세요.', 'Vença uma corrida contra um amigo.'],
  'Level Baker': ['Boulanger de niveaux', 'Panettiere di livelli', 'Level-Bäcker', 'Panadero de niveles', '关卡烘焙师', 'レベル職人', '레벨 제빵사', 'Padeiro de fases'],
  'Publish your first community level.': ['Publiez votre premier niveau communautaire.', 'Pubblica il tuo primo livello della community.', 'Veröffentliche dein erstes Community-Level.', 'Publica tu primer nivel de la comunidad.', '发布你的第一个社区关卡。', '初めてのコミュニティレベルを公開する。', '첫 커뮤니티 레벨을 게시하세요.', 'Publique sua primeira fase da comunidade.'],
  'Crowd Pleaser': ['Succès public', 'Piace a tutti', 'Publikumsliebling', 'Éxito de público', '人气之作', '人気者', '인기 만점', 'Sucesso de público'],
  'Get a like on one of your levels.': ['Obtenez un « j’aime » sur l’un de vos niveaux.', 'Ricevi un mi piace su uno dei tuoi livelli.', 'Erhalte ein Like für eines deiner Level.', 'Consigue un me gusta en uno de tus niveles.', '你的关卡获得一个赞。', '自分のレベルにいいねをもらう。', '내 레벨에서 좋아요를 받으세요.', 'Receba uma curtida em uma das suas fases.'],
  'Taste Tester': ['Goûteur', 'Assaggiatore', 'Vorkoster', 'Catador', '试吃员', '味見係', '맛 테스터', 'Provador'],
  "Complete another player's community level.": ['Terminez le niveau communautaire d’un autre joueur.', 'Completa il livello della community di un altro giocatore.', 'Schaffe das Community-Level eines anderen Spielers.', 'Completa el nivel de la comunidad de otro jugador.', '通关其他玩家的社区关卡。', '他のプレイヤーのコミュニティレベルをクリアする。', '다른 플레이어의 커뮤니티 레벨을 클리어하세요.', 'Conclua a fase da comunidade de outro jogador.'],
  'Pack Opener': ['Ouvreur de packs', 'Apripacchetti', 'Paket-Öffner', 'Abridor de paquetes', '开包达人', 'パック開封', '팩 오프너', 'Abridor de pacotes'],
  'Open your first toast pack.': ['Ouvrez votre premier pack de toasts.', 'Apri il tuo primo pacchetto di toast.', 'Öffne dein erstes Toastpaket.', 'Abre tu primer paquete de tostadas.', '打开你的第一个吐司包。', '初めてのトーストパックを開ける。', '첫 토스트 팩을 여세요.', 'Abra seu primeiro pacote de torradas.'],
  // ---- Menus, shop, collection, credits ----
  'Main menu': ['Menu principal', 'Menu principale', 'Hauptmenü', 'Menú principal', '主菜单', 'メインメニュー', '메인 메뉴', 'Menu principal'],
  'Supporters / Special Thanks': ['Soutiens / Remerciements', 'Sostenitori / Ringraziamenti', 'Unterstützer / Besonderer Dank', 'Patrocinadores / Agradecimientos', '支持者 / 特别感谢', 'サポーター / スペシャルサンクス', '후원자 / 특별 감사', 'Apoiadores / Agradecimentos'],
  'Open Supporters / Special Thanks': ['Ouvrir Soutiens / Remerciements', 'Apri Sostenitori / Ringraziamenti', 'Unterstützer / Besonderer Dank öffnen', 'Abrir Patrocinadores / Agradecimientos', '打开支持者 / 特别感谢', 'サポーター / スペシャルサンクスを開く', '후원자 / 특별 감사 열기', 'Abrir Apoiadores / Agradecimentos'],
  'Special Thanks': ['Remerciements', 'Ringraziamenti', 'Besonderer Dank', 'Agradecimientos', '特别感谢', 'スペシャルサンクス', '특별 감사', 'Agradecimentos'],
  'Supporters and special thanks': ['Soutiens et remerciements', 'Sostenitori e ringraziamenti', 'Unterstützer und besonderer Dank', 'Patrocinadores y agradecimientos', '支持者与特别感谢', 'サポーターとスペシャルサンクス', '후원자와 특별 감사', 'Apoiadores e agradecimentos'],
  'Supporters & Special Thanks': ['Soutiens et remerciements', 'Sostenitori e ringraziamenti', 'Unterstützer & besonderer Dank', 'Patrocinadores y agradecimientos', '支持者与特别感谢', 'サポーター＆スペシャルサンクス', '후원자 & 특별 감사', 'Apoiadores e agradecimentos'],
  'A big thank-you to everyone who helps Toast Toss!': ['Un grand merci à tous ceux qui aident Toast Toss !', 'Un grande grazie a tutti quelli che aiutano Toast Toss!', 'Ein großes Dankeschön an alle, die Toast Toss unterstützen!', '¡Muchas gracias a todos los que ayudan a Toast Toss!', '衷心感谢所有帮助 Toast Toss 的人！', 'Toast Toss を応援してくれるみなさん、本当にありがとう！', 'Toast Toss를 도와주신 모든 분께 큰 감사를!', 'Um enorme obrigado a todos que ajudam o Toast Toss!'],
  '1. Contributors to the game': ['1. Contributeurs au jeu', '1. Chi ha contribuito al gioco', '1. Mitwirkende am Spiel', '1. Colaboradores del juego', '1. 游戏贡献者', '1. ゲームの協力者', '1. 게임 기여자', '1. Colaboradores do jogo'],
  '2. Other Helpers': ['2. Autres aides', '2. Altri aiutanti', '2. Weitere Helfer', '2. Otros ayudantes', '2. 其他帮手', '2. その他の協力者', '2. 그 밖의 도움을 주신 분', '2. Outros ajudantes'],
  '3. Donators / Subs': ['3. Donateurs / Abonnés', '3. Donatori / Abbonati', '3. Spender / Subs', '3. Donantes / Suscriptores', '3. 捐助者 / 订阅者', '3. 寄付 / サブスク', '3. 후원자 / 구독자', '3. Doadores / Inscritos'],
  'Music': ['Musique', 'Musica', 'Musik', 'Música', '音乐', '音楽', '음악', 'Música'],
  'Twitch Mods': ['Modos Twitch', 'Mod di Twitch', 'Twitch-Mods', 'Mods de Twitch', 'Twitch 房管', 'Twitch モデレーター', 'Twitch 모더레이터', 'Mods da Twitch'],
  'Crumb currency': ['Monnaie : miettes', 'Valuta: briciole', 'Währung: Krümel', 'Moneda: migas', '面包屑货币', 'クラム（通貨）', '부스러기 화폐', 'Moeda: migalhas'],
  'Toast pack': ['Pack de toasts', 'Pacchetto di toast', 'Toastpaket', 'Paquete de tostadas', '吐司包', 'トーストパック', '토스트 팩', 'Pacote de torradas'],
  'Toast pack. Tap anywhere to open.': ['Pack de toasts. Touchez n’importe où pour l’ouvrir.', 'Pacchetto di toast. Tocca ovunque per aprirlo.', 'Toastpaket. Tippe irgendwo, um es zu öffnen.', 'Paquete de tostadas. Toca en cualquier lugar para abrirlo.', '吐司包。点击任意位置打开。', 'トーストパック。どこでもタップで開封。', '토스트 팩. 아무 곳이나 탭해서 여세요.', 'Pacote de torradas. Toque em qualquer lugar para abrir.'],
  'Sealed toast pack': ['Pack de toasts scellé', 'Pacchetto di toast sigillato', 'Versiegeltes Toastpaket', 'Paquete de tostadas sellado', '未开封的吐司包', '未開封のトーストパック', '봉인된 토스트 팩', 'Pacote de torradas lacrado'],
  '← Back to Shop': ['← Retour à la boutique', '← Torna al negozio', '← Zurück zum Shop', '← Volver a la tienda', '← 返回商店', '← ショップへ戻る', '← 상점으로', '← Voltar à loja'],
  'Secret': ['Secret', 'Segreto', 'Geheim', 'Secreto', '隐藏', 'シークレット', '비밀', 'Secreto'],
  'Could not redeem the code.': ['Impossible d’utiliser le code.', 'Impossibile riscattare il codice.', 'Der Code konnte nicht eingelöst werden.', 'No se pudo canjear el código.', '无法兑换此兑换码。', 'コードを引き換えられませんでした。', '코드를 사용할 수 없습니다.', 'Não foi possível resgatar o código.'],
  'You already own everything from this code.': ['Vous possédez déjà tout ce que donne ce code.', 'Possiedi già tutto ciò che dà questo codice.', 'Du besitzt schon alles aus diesem Code.', 'Ya tienes todo lo que da este código.', '你已拥有此兑换码的全部内容。', 'このコードの内容はすべて持っています。', '이 코드의 아이템을 이미 모두 가지고 있어요.', 'Você já tem tudo deste código.'],
  'Code accepted.': ['Code accepté.', 'Codice accettato.', 'Code angenommen.', 'Código aceptado.', '兑换成功。', 'コードを受け付けました。', '코드가 적용되었어요.', 'Código aceito.'],
  'Code accepted! Its skin arrives with the next game update.': ['Code accepté ! Son skin arrivera avec la prochaine mise à jour.', 'Codice accettato! La skin arriverà con il prossimo aggiornamento.', 'Code angenommen! Der Skin kommt mit dem nächsten Update.', '¡Código aceptado! Su aspecto llegará con la próxima actualización.', '兑换成功！皮肤将随下次游戏更新送达。', 'コードを受け付けました！スキンは次のアップデートで届きます。', '코드 적용! 스킨은 다음 업데이트에서 지급돼요.', 'Código aceito! A skin chega na próxima atualização.'],
  'Secret unlocked: Burnt Crumbs trail! Equip it in your collection.': ['Secret débloqué : traînée Miettes brûlées ! Équipez-la dans votre collection.', 'Segreto sbloccato: scia Briciole bruciate! Equipaggiala nella collezione.', 'Geheimnis freigeschaltet: Spur „Verbrannte Krümel“! Rüste sie in deiner Sammlung aus.', '¡Secreto desbloqueado: estela Migas quemadas! Equípala en tu colección.', '隐藏内容解锁：烤焦面包屑拖尾！去收藏中装备吧。', 'シークレット解放：焦げクラムトレイル！コレクションで装備しよう。', '비밀 해금: 탄 부스러기 트레일! 컬렉션에서 장착하세요.', 'Segredo desbloqueado: rastro Migalhas queimadas! Equipe na sua coleção.'],
  'Secret unlocked: Burnt Toast + Burnt Crumbs trail! Equip them in your collection.': ['Secret débloqué : Toast brûlé + traînée Miettes brûlées ! Équipez-les dans votre collection.', 'Segreto sbloccato: Toast bruciato + scia Briciole bruciate! Equipaggiali nella collezione.', 'Geheimnis freigeschaltet: Verbrannter Toast + Spur „Verbrannte Krümel“! Rüste sie in deiner Sammlung aus.', '¡Secreto desbloqueado: Tostada quemada + estela Migas quemadas! Equípalas en tu colección.', '隐藏内容解锁：烤焦吐司 + 烤焦面包屑拖尾！去收藏中装备吧。', 'シークレット解放：焦げトースト＋焦げクラムトレイル！コレクションで装備しよう。', '비밀 해금: 탄 토스트 + 탄 부스러기 트레일! 컬렉션에서 장착하세요.', 'Segredo desbloqueado: Torrada queimada + rastro Migalhas queimadas! Equipe na sua coleção.'],
  'Secret unlocked: Mold Toast! Equip it in your collection.': ['Secret débloqué : Toast moisi ! Équipez-le dans votre collection.', 'Segreto sbloccato: Toast ammuffito! Equipaggialo nella collezione.', 'Geheimnis freigeschaltet: Schimmeltoast! Rüste ihn in deiner Sammlung aus.', '¡Secreto desbloqueado: Tostada mohosa! Equípala en tu colección.', '隐藏内容解锁：发霉吐司！去收藏中装备吧。', 'シークレット解放：カビトースト！コレクションで装備しよう。', '비밀 해금: 곰팡이 토스트! 컬렉션에서 장착하세요.', 'Segredo desbloqueado: Torrada mofada! Equipe na sua coleção.'],
  'Trail selection failed.': ['Impossible de choisir la traînée.', 'Selezione della scia non riuscita.', 'Spur konnte nicht gewählt werden.', 'No se pudo elegir la estela.', '拖尾选择失败。', 'トレイルを選択できませんでした。', '트레일 선택에 실패했어요.', 'Não foi possível escolher o rastro.'],
  'Shop action failed.': ['L’action de la boutique a échoué.', 'Operazione del negozio non riuscita.', 'Shop-Aktion fehlgeschlagen.', 'La acción de la tienda falló.', '商店操作失败。', 'ショップの操作に失敗しました。', '상점 작업에 실패했어요.', 'A ação da loja falhou.'],
  'click to race it': ['cliquez pour l’affronter', 'clicca per sfidarlo', 'klicken, um dagegen anzutreten', 'haz clic para competir', '点击与之竞速', 'クリックで勝負', '클릭해서 대결', 'clique para competir'],
  'Thanks! The creator got your like.': ['Merci ! Le créateur a reçu votre « j’aime ».', 'Grazie! Il creatore ha ricevuto il tuo mi piace.', 'Danke! Der Ersteller hat dein Like bekommen.', '¡Gracias! El creador recibió tu me gusta.', '谢谢！创作者收到了你的赞。', 'ありがとう！作者にいいねが届きました。', '고마워요! 제작자에게 좋아요가 전달됐어요.', 'Obrigado! O criador recebeu sua curtida.'],
  'Enjoyed this level?': ['Ce niveau vous a plu ?', 'Ti è piaciuto questo livello?', 'Hat dir das Level gefallen?', '¿Te gustó este nivel?', '喜欢这个关卡吗？', 'このレベルは楽しかった？', '이 레벨이 마음에 드셨나요?', 'Curtiu esta fase?'],
  // ---- Community levels (community-levels.js) ----
  'Cleared!': ['Réussi !', 'Completato!', 'Geschafft!', '¡Superado!', '通关！', 'クリア！', '클리어!', 'Concluída!'],
  'Cleared! New best on your published level.': ['Réussi ! Nouveau record sur votre niveau publié.', 'Completato! Nuovo record sul tuo livello pubblicato.', 'Geschafft! Neue Bestzeit auf deinem veröffentlichten Level.', '¡Superado! Nuevo récord en tu nivel publicado.', '通关！刷新了你已发布关卡的最佳纪录。', 'クリア！公開中のレベルで自己ベスト更新。', '클리어! 게시한 레벨에서 최고 기록 경신.', 'Concluída! Novo recorde na sua fase publicada.'],
  'Cleared! You can update the published version.': ['Réussi ! Vous pouvez mettre à jour la version publiée.', 'Completato! Puoi aggiornare la versione pubblicata.', 'Geschafft! Du kannst die veröffentlichte Version aktualisieren.', '¡Superado! Ya puedes actualizar la versión publicada.', '通关！现在可以更新已发布的版本。', 'クリア！公開中のバージョンを更新できます。', '클리어! 게시된 버전을 업데이트할 수 있어요.', 'Concluída! Você pode atualizar a versão publicada.'],
  'Publishing needs the online server, which is not configured.': ['La publication nécessite le serveur en ligne, qui n’est pas configuré.', 'Per pubblicare serve il server online, che non è configurato.', 'Zum Veröffentlichen wird der Online-Server gebraucht, der nicht eingerichtet ist.', 'Publicar requiere el servidor en línea, que no está configurado.', '发布需要在线服务器，但尚未配置。', '公開にはオンラインサーバーが必要ですが、設定されていません。', '게시하려면 온라인 서버가 필요한데 설정되어 있지 않아요.', 'Publicar exige o servidor online, que não está configurado.'],
  'Published version updated.': ['Version publiée mise à jour.', 'Versione pubblicata aggiornata.', 'Veröffentlichte Version aktualisiert.', 'Versión publicada actualizada.', '已更新发布版本。', '公開バージョンを更新しました。', '게시된 버전을 업데이트했어요.', 'Versão publicada atualizada.'],
  'Published! Everyone can play it now.': ['Publié ! Tout le monde peut y jouer.', 'Pubblicato! Ora tutti possono giocarci.', 'Veröffentlicht! Jetzt können alle es spielen.', '¡Publicado! Ya todos pueden jugarlo.', '已发布！现在所有人都能玩了。', '公開しました！みんなが遊べます。', '게시 완료! 이제 모두가 플레이할 수 있어요.', 'Publicada! Agora todos podem jogar.'],
  'Not logged in to Steam': ['Non connecté à Steam', 'Accesso a Steam non effettuato', 'Nicht bei Steam angemeldet', 'Sin sesión en Steam', '未登录 Steam', 'Steam に未ログイン', 'Steam에 로그인하지 않음', 'Sem login na Steam'],
  'No levels yet. Press "+ New level" to build your first one.': ['Aucun niveau pour l’instant. Appuyez sur « + Nouveau niveau » pour créer le premier.', 'Nessun livello per ora. Premi "+ Nuovo livello" per creare il primo.', 'Noch keine Level. Drücke „+ Neues Level“, um dein erstes zu bauen.', 'Aún no hay niveles. Pulsa "+ Nuevo nivel" para crear el primero.', '还没有关卡。点击“+ 新关卡”制作第一个吧。', 'まだレベルがありません。「+ 新しいレベル」で最初のレベルを作ろう。', '아직 레벨이 없어요. "+ 새 레벨"을 눌러 첫 레벨을 만들어 보세요.', 'Nenhuma fase ainda. Toque em "+ Nova fase" para criar a primeira.'],
  'Buy slot': ['Acheter un emplacement', 'Compra slot', 'Platz kaufen', 'Comprar espacio', '购买栏位', '枠を購入', '슬롯 구매', 'Comprar espaço'],
  'All publish slots unlocked!': ['Tous les emplacements de publication sont débloqués !', 'Tutti gli slot di pubblicazione sbloccati!', 'Alle Veröffentlichungsplätze freigeschaltet!', '¡Todos los espacios de publicación desbloqueados!', '所有发布栏位已解锁！', '公開枠をすべて解放しました！', '모든 게시 슬롯 해금!', 'Todos os espaços de publicação desbloqueados!'],
  'Not cleared yet: test it and reach the toaster to publish.': ['Pas encore réussi : testez-le et atteignez le grille-pain pour le publier.', 'Non ancora completato: provalo e raggiungi il tostapane per pubblicarlo.', 'Noch nicht geschafft: teste es und erreiche den Toaster, um es zu veröffentlichen.', 'Aún sin superar: pruébalo y llega a la tostadora para publicarlo.', '尚未通关：测试并抵达烤面包机后即可发布。', '未クリア：テストしてトースターに着くと公開できます。', '아직 클리어 안 함: 테스트해서 토스터에 도착하면 게시할 수 있어요.', 'Ainda não concluída: teste e chegue à torradeira para publicar.'],
  'hidden after player reports.': ['masqué après des signalements.', 'nascosto dopo le segnalazioni.', 'nach Meldungen ausgeblendet.', 'oculto tras reportes de jugadores.', '因玩家举报已隐藏。', 'プレイヤーの報告により非表示。', '플레이어 신고로 숨겨짐.', 'oculta após denúncias de jogadores.'],
  'you have changes that are not uploaded.': ['vous avez des changements non envoyés.', 'hai modifiche non caricate.', 'du hast Änderungen, die nicht hochgeladen sind.', 'tienes cambios sin subir.', '你有尚未上传的修改。', 'アップロードしていない変更があります。', '업로드하지 않은 변경 사항이 있어요.', 'você tem alterações não enviadas.'],
  'published.': ['publié.', 'pubblicato.', 'veröffentlicht.', 'publicado.', '已发布。', '公開中。', '게시됨.', 'publicada.'],
  'ready to publish.': ['prêt à publier.', 'pronto da pubblicare.', 'bereit zum Veröffentlichen.', 'listo para publicar.', '可以发布。', '公開できます。', '게시 준비 완료.', 'pronta para publicar.'],
  'Clear the changed level first.': ['Réussissez d’abord le niveau modifié.', 'Prima completa il livello modificato.', 'Schaffe zuerst das geänderte Level.', 'Primero supera el nivel modificado.', '请先通关修改后的关卡。', '先に変更したレベルをクリアしてください。', '먼저 변경된 레벨을 클리어하세요.', 'Primeiro conclua a fase alterada.'],
  'Unpublish? Likes are lost': ['Retirer ? Les « j’aime » seront perdus', 'Ritirare? I mi piace andranno persi', 'Zurückziehen? Likes gehen verloren', '¿Retirar? Se pierden los me gusta', '取消发布？点赞将会丢失', '公開停止？いいねは失われます', '게시 취소? 좋아요가 사라져요', 'Despublicar? As curtidas serão perdidas'],
  'Level unpublished. Its slot is free again.': ['Niveau retiré. Son emplacement est de nouveau libre.', 'Livello ritirato. Il suo slot è di nuovo libero.', 'Level zurückgezogen. Sein Platz ist wieder frei.', 'Nivel retirado. Su espacio vuelve a estar libre.', '关卡已取消发布，栏位已空出。', '公開を停止しました。枠が空きました。', '레벨 게시를 취소했어요. 슬롯이 다시 비었어요.', 'Fase despublicada. O espaço está livre de novo.'],
  'Clear the level first.': ['Réussissez d’abord le niveau.', 'Prima completa il livello.', 'Schaffe zuerst das Level.', 'Primero supera el nivel.', '请先通关该关卡。', '先にレベルをクリアしてください。', '먼저 레벨을 클리어하세요.', 'Primeiro conclua a fase.'],
  'The online server is unreachable.': ['Le serveur en ligne est injoignable.', 'Il server online non è raggiungibile.', 'Der Online-Server ist nicht erreichbar.', 'No se puede contactar con el servidor en línea.', '无法连接在线服务器。', 'オンラインサーバーに接続できません。', '온라인 서버에 연결할 수 없어요.', 'O servidor online está inacessível.'],
  'Delete + unpublish?': ['Supprimer + retirer ?', 'Eliminare + ritirare?', 'Löschen + zurückziehen?', '¿Eliminar y retirar?', '删除并取消发布？', '削除して公開停止？', '삭제 + 게시 취소?', 'Excluir + despublicar?'],
  'Delete for good?': ['Supprimer définitivement ?', 'Eliminare per sempre?', 'Endgültig löschen?', '¿Eliminar para siempre?', '永久删除？', '完全に削除しますか？', '영구 삭제할까요?', 'Excluir de vez?'],
  'Level deleted.': ['Niveau supprimé.', 'Livello eliminato.', 'Level gelöscht.', 'Nivel eliminado.', '关卡已删除。', 'レベルを削除しました。', '레벨을 삭제했어요.', 'Fase excluída.'],
  'Level IDs have 7 letters and numbers.': ['Les ID de niveau ont 7 lettres et chiffres.', 'Gli ID dei livelli hanno 7 lettere e numeri.', 'Level-IDs haben 7 Buchstaben und Ziffern.', 'Los ID de nivel tienen 7 letras y números.', '关卡 ID 由 7 位字母和数字组成。', 'レベルIDは英数字7文字です。', '레벨 ID는 영문과 숫자 7자리예요.', 'IDs de fase têm 7 letras e números.'],
  'Loading levels…': ['Chargement des niveaux…', 'Caricamento livelli…', 'Level werden geladen…', 'Cargando niveles…', '正在加载关卡…', 'レベルを読み込み中…', '레벨 불러오는 중…', 'Carregando fases…'],
  'You can still play levels from a code.': ['Vous pouvez toujours jouer à des niveaux avec un code.', 'Puoi comunque giocare livelli da un codice.', 'Level per Code kannst du trotzdem spielen.', 'Aún puedes jugar niveles con un código.', '你仍可以通过代码游玩关卡。', 'コードからレベルを遊ぶことはできます。', '코드로 레벨을 플레이할 수는 있어요.', 'Você ainda pode jogar fases por código.'],
  'No more levels.': ['Plus de niveaux.', 'Nessun altro livello.', 'Keine weiteren Level.', 'No hay más niveles.', '没有更多关卡了。', 'これ以上レベルはありません。', '레벨이 더 없어요.', 'Não há mais fases.'],
  'No levels published yet. Build one in the Level Builder!': ['Aucun niveau publié. Créez-en un dans le Créateur de niveaux !', 'Nessun livello pubblicato. Creane uno nell’Editor di livelli!', 'Noch keine Level veröffentlicht. Bau eins im Level-Baukasten!', 'Aún no hay niveles publicados. ¡Crea uno en el Creador de niveles!', '还没有已发布的关卡。去关卡编辑器做一个吧！', '公開されたレベルはまだありません。レベルビルダーで作ろう！', '아직 게시된 레벨이 없어요. 레벨 빌더에서 만들어 보세요!', 'Nenhuma fase publicada ainda. Crie uma no Criador de fases!'],
  'Loading…': ['Chargement…', 'Caricamento…', 'Lädt…', 'Cargando…', '加载中…', '読み込み中…', '불러오는 중…', 'Carregando…'],
  'Clear the level to like it.': ['Réussissez le niveau pour l’aimer.', 'Completa il livello per mettere mi piace.', 'Schaffe das Level, um es zu liken.', 'Supera el nivel para darle me gusta.', '通关后才能点赞。', 'クリアするといいねできます。', '레벨을 클리어해야 좋아요를 누를 수 있어요.', 'Conclua a fase para curtir.'],
  'Report as offensive?': ['Signaler comme offensant ?', 'Segnalare come offensivo?', 'Als anstößig melden?', '¿Reportar como ofensivo?', '举报为不当内容？', '不適切として報告しますか？', '불쾌한 콘텐츠로 신고할까요?', 'Denunciar como ofensiva?'],
  'Thanks, the level was reported.': ['Merci, le niveau a été signalé.', 'Grazie, il livello è stato segnalato.', 'Danke, das Level wurde gemeldet.', 'Gracias, el nivel fue reportado.', '谢谢，已举报该关卡。', 'ありがとう、レベルを報告しました。', '고마워요, 레벨을 신고했어요.', 'Obrigado, a fase foi denunciada.'],
  'Reach the toaster once to like this level.': ['Atteignez le grille-pain une fois pour aimer ce niveau.', 'Raggiungi il tostapane una volta per mettere mi piace.', 'Erreiche einmal den Toaster, um das Level zu liken.', 'Llega una vez a la tostadora para darle me gusta.', '抵达一次烤面包机后才能点赞。', '一度トースターに着くといいねできます。', '토스터에 한 번 도착해야 좋아요를 누를 수 있어요.', 'Chegue à torradeira uma vez para curtir esta fase.'],
  'Copy failed': ['Échec de la copie', 'Copia non riuscita', 'Kopieren fehlgeschlagen', 'Error al copiar', '复制失败', 'コピーに失敗しました', '복사 실패', 'Falha ao copiar'],
  // ---- Level Builder (community-editor.js) ----
  'Drag objects to move them. Arrow keys nudge the selected one. Right-click anything to delete it.': ['Faites glisser les objets pour les déplacer. Les flèches déplacent l’objet choisi. Clic droit pour supprimer.', 'Trascina gli oggetti per spostarli. Le frecce spostano quello selezionato. Clic destro per eliminare.', 'Ziehe Objekte, um sie zu bewegen. Pfeiltasten schieben das gewählte. Rechtsklick löscht.', 'Arrastra los objetos para moverlos. Las flechas mueven el seleccionado. Clic derecho para borrar.', '拖动物体即可移动。方向键微调选中的物体。右键删除。', 'ドラッグで移動。矢印キーで選択中のものを微調整。右クリックで削除。', '드래그해서 옮기세요. 방향키로 선택한 것을 미세 조정. 우클릭으로 삭제.', 'Arraste os objetos para movê-los. As setas ajustam o selecionado. Clique direito para excluir.'],
  'Click objects to remove them.': ['Cliquez sur les objets pour les retirer.', 'Clicca sugli oggetti per rimuoverli.', 'Klicke Objekte an, um sie zu entfernen.', 'Haz clic en los objetos para quitarlos.', '点击物体即可移除。', 'クリックで取り除く。', '클릭해서 제거하세요.', 'Clique nos objetos para removê-los.'],
  'Click for a 2-tile shelf, or drag sideways to make it longer.': ['Cliquez pour une étagère de 2 cases, ou glissez sur le côté pour l’allonger.', 'Clicca per una mensola da 2 caselle, o trascina di lato per allungarla.', 'Klicke für ein Regal mit 2 Feldern oder ziehe seitwärts, um es zu verlängern.', 'Haz clic para un estante de 2 casillas o arrastra de lado para alargarlo.', '点击放置 2 格架子，横向拖动可加长。', 'クリックで2マスの棚、横にドラッグで長く。', '클릭하면 2칸 선반, 옆으로 드래그하면 길어져요.', 'Clique para uma prateleira de 2 blocos, ou arraste para o lado para alongar.'],
  'Hot and cold every 2 seconds, starts hot. Click for 2 tiles or drag sideways for more.': ['Chaud et froid toutes les 2 secondes, commence chaud. Cliquez pour 2 cases ou glissez sur le côté pour plus.', 'Caldo e freddo ogni 2 secondi, parte caldo. Clicca per 2 caselle o trascina di lato per averne di più.', 'Alle 2 Sekunden heiß und kalt, startet heiß. Klicke für 2 Felder oder ziehe seitwärts für mehr.', 'Caliente y frío cada 2 segundos, empieza caliente. Haz clic para 2 casillas o arrastra de lado para más.', '每 2 秒冷热交替，开始时是热的。点击放置 2 格，横向拖动可加长。', '2秒ごとに熱い・冷たいが入れ替わり、最初は熱い。クリックで2マス、横にドラッグで長く。', '2초마다 뜨거움과 차가움이 바뀌고, 뜨겁게 시작해요. 클릭하면 2칸, 옆으로 드래그하면 더 길게.', 'Quente e frio a cada 2 segundos, começa quente. Clique para 2 blocos ou arraste para o lado para mais.'],
  'Cold stove': ['Plaque froide', 'Fornello freddo', 'Kalter Herd', 'Fogón frío', '冷炉灶', '冷たいコンロ', '꺼진 레인지', 'Fogão frio'],
  'Like the stove, but starts cold: hot when the other one is cold.': ['Comme la plaque, mais commence froide : chaude quand l’autre est froide.', 'Come il fornello, ma parte freddo: caldo quando l’altro è freddo.', 'Wie der Herd, startet aber kalt: heiß, wenn der andere kalt ist.', 'Como el fogón, pero empieza frío: caliente cuando el otro está frío.', '与炉灶相同，但开始时是冷的：另一种冷时它就热。', 'コンロと同じだが最初は冷たい：もう一方が冷たいときに熱い。', '레인지와 같지만 차갑게 시작해요: 다른 레인지가 차가울 때 뜨거워요.', 'Como o fogão, mas começa frio: quente quando o outro está frio.'],
  'Always 2 tiles. Cracks and breaks shortly after the toast lands on it.': ['Toujours 2 cases. Se fissure et casse peu après l’atterrissage du toast.', 'Sempre 2 caselle. Si crepa e si rompe poco dopo che il toast ci atterra.', 'Immer 2 Felder. Bekommt Risse und zerbricht kurz nach der Landung des Toasts.', 'Siempre 2 casillas. Se agrieta y se rompe poco después de que aterrice la tostada.', '固定 2 格。吐司落上后不久就会裂开破碎。', '常に2マス。トーストが乗るとすぐにヒビが入って割れる。', '항상 2칸. 토스트가 올라가면 곧 금이 가고 깨져요.', 'Sempre 2 blocos. Racha e quebra logo depois que a torrada pousa.'],
  'Always 3 tiles. Slippery: the toast keeps sliding.': ['Toujours 3 cases. Glissant : le toast continue de glisser.', 'Sempre 3 caselle. Scivoloso: il toast continua a scivolare.', 'Immer 3 Felder. Rutschig: Der Toast rutscht weiter.', 'Siempre 3 casillas. Resbaladiza: la tostada sigue deslizándose.', '固定 3 格。很滑：吐司会一直滑。', '常に3マス。すべる：トーストが滑り続ける。', '항상 3칸. 미끄러워요: 토스트가 계속 미끄러져요.', 'Sempre 3 blocos. Escorregadia: a torrada continua deslizando.'],
  'A solid wall. Click for one tile, drag up to make it taller.': ['Un mur solide. Cliquez pour une case, glissez vers le haut pour l’agrandir.', 'Un muro solido. Clicca per una casella, trascina in alto per alzarlo.', 'Eine feste Wand. Klicke für ein Feld, ziehe nach oben, um sie höher zu machen.', 'Un muro sólido. Haz clic para una casilla, arrastra hacia arriba para hacerlo más alto.', '实心墙。点击放置 1 格，向上拖动可加高。', '頑丈な壁。クリックで1マス、上にドラッグで高く。', '단단한 벽. 클릭하면 1칸, 위로 드래그하면 높아져요.', 'Uma parede sólida. Clique para um bloco, arraste para cima para aumentar.'],
  'The toast sticks to it, then slowly slides down. Drag up to make it taller.': ['Le toast y colle, puis glisse lentement vers le bas. Glissez vers le haut pour l’agrandir.', 'Il toast ci si attacca e poi scivola lentamente giù. Trascina in alto per alzarlo.', 'Der Toast bleibt kleben und rutscht dann langsam herunter. Ziehe nach oben, um sie höher zu machen.', 'La tostada se pega y luego se desliza despacio. Arrastra hacia arriba para hacerlo más alto.', '吐司会粘住，然后慢慢滑下。向上拖动可加高。', 'トーストがくっつき、ゆっくり滑り落ちる。上にドラッグで高く。', '토스트가 달라붙었다가 천천히 미끄러져 내려와요. 위로 드래그하면 높아져요.', 'A torrada gruda e depois escorrega devagar. Arraste para cima para aumentar.'],
  'Bouncy. Drag sideways for a block, or up for a wall.': ['Rebondissant. Glissez sur le côté pour un bloc, ou vers le haut pour un mur.', 'Rimbalzante. Trascina di lato per un blocco o in alto per un muro.', 'Federnd. Ziehe seitwärts für einen Block oder nach oben für eine Wand.', 'Rebota. Arrastra de lado para un bloque o hacia arriba para un muro.', '有弹性。横向拖动做成方块，向上拖动做成墙。', 'よく弾む。横にドラッグでブロック、上にドラッグで壁。', '통통 튀어요. 옆으로 드래그하면 블록, 위로 드래그하면 벽.', 'Elástica. Arraste para o lado para um bloco, ou para cima para uma parede.'],
  'A moving platform. Drag the way it should slide; the faded copy shows where it stops.': ['Une plateforme mobile. Glissez dans le sens du mouvement ; la copie estompée montre où elle s’arrête.', 'Una piattaforma mobile. Trascina nella direzione in cui deve scorrere; la copia sbiadita mostra dove si ferma.', 'Eine bewegliche Plattform. Ziehe in die Richtung, in die sie gleiten soll; die blasse Kopie zeigt, wo sie stoppt.', 'Una plataforma móvil. Arrastra hacia donde debe deslizarse; la copia tenue muestra dónde se detiene.', '移动平台。朝它滑动的方向拖动；半透明的影子显示停止位置。', '動く足場。滑らせたい方向にドラッグ。うすい影が止まる位置を示す。', '움직이는 발판. 미끄러질 방향으로 드래그하세요. 흐린 복사본이 멈추는 위치예요.', 'Uma plataforma móvel. Arraste na direção em que deve deslizar; a cópia apagada mostra onde ela para.'],
  'Stabs along its path. Drag the way it should move.': ['Pique le long de sa trajectoire. Glissez dans le sens du mouvement.', 'Colpisce lungo il suo percorso. Trascina nella direzione in cui deve muoversi.', 'Sticht entlang ihres Wegs. Ziehe in die Richtung, in die sie sich bewegen soll.', 'Pincha a lo largo de su recorrido. Arrastra hacia donde debe moverse.', '沿路径刺出。朝它移动的方向拖动。', '経路に沿って突き刺す。動かしたい方向にドラッグ。', '경로를 따라 찔러요. 움직일 방향으로 드래그하세요.', 'Espeta ao longo do caminho. Arraste na direção em que deve se mover.'],
  'A spinning blade. Click to place it.': ['Une lame qui tourne. Cliquez pour la placer.', 'Una lama rotante. Clicca per posizionarla.', 'Eine rotierende Klinge. Klicke, um sie zu platzieren.', 'Una cuchilla giratoria. Haz clic para colocarla.', '旋转的刀片。点击放置。', '回転する刃。クリックで配置。', '회전하는 칼날. 클릭해서 놓으세요.', 'Uma lâmina giratória. Clique para colocá-la.'],
  'The toaster that fires the toast. It floats mid-screen; click to move it sideways (not into the shaded area).': ['Le grille-pain qui lance le toast. Il flotte au milieu de l’écran ; cliquez pour le déplacer sur le côté (pas dans la zone grisée).', 'Il tostapane che spara il toast. Fluttua a metà schermo; clicca per spostarlo di lato (non nell’area ombreggiata).', 'Der Toaster, der den Toast abfeuert. Er schwebt in Bildschirmmitte; klicke, um ihn seitlich zu verschieben (nicht in den schattierten Bereich).', 'La tostadora que lanza la tostada. Flota a media pantalla; haz clic para moverla de lado (no a la zona sombreada).', '发射吐司的烤面包机。它悬浮在屏幕中部；点击可横向移动（不能进入阴影区）。', 'トーストを発射するトースター。画面中央に浮かぶ。クリックで横に移動（影の部分には置けない）。', '토스트를 발사하는 토스터. 화면 가운데에 떠 있어요. 클릭해서 옆으로 옮기세요(음영 구역 제외).', 'A torradeira que lança a torrada. Ela flutua no meio da tela; clique para movê-la para o lado (não na área sombreada).'],
  'The goal toaster. Click on a shelf to put it there.': ['Le grille-pain d’arrivée. Cliquez sur une étagère pour l’y placer.', 'Il tostapane finale. Clicca su una mensola per metterlo lì.', 'Der Ziel-Toaster. Klicke auf ein Regal, um ihn dort hinzustellen.', 'La tostadora meta. Haz clic en un estante para ponerla ahí.', '终点烤面包机。点击架子将它放上去。', 'ゴールのトースター。棚をクリックして置く。', '목표 토스터. 선반을 클릭해서 놓으세요.', 'A torradeira final. Clique em uma prateleira para colocá-la lá.'],
  'Goal': ['Arrivée', 'Traguardo', 'Ziel', 'Meta', '终点', 'ゴール', '목표', 'Chegada'],
  'START': ['DÉPART', 'PARTENZA', 'START', 'INICIO', '起点', 'スタート', '시작', 'INÍCIO'],
  'GOAL': ['ARRIVÉE', 'TRAGUARDO', 'ZIEL', 'META', '终点', 'ゴール', '목표', 'CHEGADA'],
  'Ground': ['Sol', 'Terreno', 'Boden', 'Suelo', '地面', '足場', '바닥', 'Chão'],
  'Walls': ['Murs', 'Muri', 'Wände', 'Muros', '墙壁', '壁', '벽', 'Paredes'],
  'Hazards': ['Dangers', 'Pericoli', 'Gefahren', 'Peligros', '危险物', '危険物', '위험물', 'Perigos'],
  'Toasters': ['Grille-pain', 'Tostapane', 'Toaster', 'Tostadoras', '烤面包机', 'トースター', '토스터', 'Torradeiras'],
  'Wall': ['Mur', 'Muro', 'Wand', 'Muro', '墙', '壁', '벽', 'Parede'],
  'Knife': ['Couteau', 'Coltello', 'Messer', 'Cuchillo', '刀', 'ナイフ', '칼', 'Faca'],
  'Object': ['Objet', 'Oggetto', 'Objekt', 'Objeto', '物体', 'オブジェクト', '오브젝트', 'Objeto'],
  'Some objects were resized to the builder sizes (butter 3 tiles, plates 2, shelves and stoves at least 2).': ['Certains objets ont été redimensionnés aux tailles du créateur (beurre 3 cases, assiettes 2, étagères et plaques au moins 2).', 'Alcuni oggetti sono stati ridimensionati alle misure dell’editor (burro 3 caselle, piatti 2, mensole e fornelli almeno 2).', 'Einige Objekte wurden auf die Baukasten-Größen angepasst (Butter 3 Felder, Teller 2, Regale und Herde mindestens 2).', 'Algunos objetos se ajustaron a los tamaños del creador (mantequilla 3 casillas, platos 2, estantes y fogones al menos 2).', '部分物体已调整为编辑器尺寸（黄油 3 格，盘子 2 格，架子和炉灶至少 2 格）。', '一部のオブジェクトをビルダーのサイズに合わせました（バター3マス、皿2マス、棚とコンロは2マス以上）。', '일부 오브젝트를 빌더 크기로 조정했어요(버터 3칸, 접시 2칸, 선반과 레인지는 최소 2칸).', 'Alguns objetos foram ajustados aos tamanhos do criador (manteiga 3 blocos, pratos 2, prateleiras e fogões pelo menos 2).'],
  'Level name': ['Nom du niveau', 'Nome del livello', 'Levelname', 'Nombre del nivel', '关卡名称', 'レベル名', '레벨 이름', 'Nome da fase'],
  'Level length in tiles': ['Longueur du niveau en cases', 'Lunghezza del livello in caselle', 'Levellänge in Feldern', 'Longitud del nivel en casillas', '关卡长度（格）', 'レベルの長さ（マス）', '레벨 길이(칸)', 'Comprimento da fase em blocos'],
  'Level length': ['Longueur du niveau', 'Lunghezza del livello', 'Levellänge', 'Longitud del nivel', '关卡长度', 'レベルの長さ', '레벨 길이', 'Comprimento da fase'],
  'Undo (Ctrl+Z)': ['Annuler (Ctrl+Z)', 'Annulla (Ctrl+Z)', 'Rückgängig (Strg+Z)', 'Deshacer (Ctrl+Z)', '撤销 (Ctrl+Z)', '元に戻す (Ctrl+Z)', '실행 취소 (Ctrl+Z)', 'Desfazer (Ctrl+Z)'],
  'Redo (Ctrl+Y)': ['Rétablir (Ctrl+Y)', 'Ripeti (Ctrl+Y)', 'Wiederholen (Strg+Y)', 'Rehacer (Ctrl+Y)', '重做 (Ctrl+Y)', 'やり直す (Ctrl+Y)', '다시 실행 (Ctrl+Y)', 'Refazer (Ctrl+Y)'],
  '▦ Grid': ['▦ Grille', '▦ Griglia', '▦ Raster', '▦ Cuadrícula', '▦ 网格', '▦ グリッド', '▦ 격자', '▦ Grade'],
  'Show or hide the tile grid': ['Afficher ou masquer la grille', 'Mostra o nascondi la griglia', 'Raster ein- oder ausblenden', 'Mostrar u ocultar la cuadrícula', '显示或隐藏网格', 'グリッドの表示／非表示', '격자 보이기/숨기기', 'Mostrar ou ocultar a grade'],
  'Click an existing object to move it instead.': ['Cliquez sur un objet existant pour le déplacer.', 'Clicca su un oggetto esistente per spostarlo.', 'Klicke ein vorhandenes Objekt an, um es stattdessen zu bewegen.', 'Haz clic en un objeto existente para moverlo.', '点击已有物体可改为移动它。', '既存のオブジェクトをクリックすると移動できます。', '기존 오브젝트를 클릭하면 옮길 수 있어요.', 'Clique em um objeto existente para movê-lo.'],
  'Move objects away from the end to make the level shorter.': ['Éloignez les objets de la fin pour raccourcir le niveau.', 'Allontana gli oggetti dalla fine per accorciare il livello.', 'Rücke Objekte vom Ende weg, um das Level kürzer zu machen.', 'Aleja los objetos del final para acortar el nivel.', '把物体移离终点才能缩短关卡。', 'レベルを短くするには、端からオブジェクトを離してください。', '레벨을 줄이려면 끝에서 오브젝트를 옮기세요.', 'Afaste os objetos do fim para encurtar a fase.'],
  'That does not fit inside the level. Make the level longer first.': ['Cela ne rentre pas dans le niveau. Allongez d’abord le niveau.', 'Non entra nel livello. Prima allunga il livello.', 'Das passt nicht ins Level. Mach das Level zuerst länger.', 'No cabe en el nivel. Primero alarga el nivel.', '放不进关卡里。请先加长关卡。', 'レベルに収まりません。先にレベルを長くしてください。', '레벨 안에 들어가지 않아요. 먼저 레벨을 늘리세요.', 'Não cabe na fase. Aumente a fase primeiro.'],
  'The level is full: it has reached the size limit.': ['Le niveau est plein : il a atteint la taille maximale.', 'Il livello è pieno: ha raggiunto il limite di dimensione.', 'Das Level ist voll: Es hat die Größengrenze erreicht.', 'El nivel está lleno: llegó al límite de tamaño.', '关卡已满：达到大小上限。', 'レベルがいっぱいです：サイズ上限に達しました。', '레벨이 가득 찼어요: 크기 제한에 도달했어요.', 'A fase está cheia: atingiu o limite de tamanho.'],
  'The start needs the shaded space to its left.': ['Le départ a besoin de l’espace grisé à sa gauche.', 'La partenza ha bisogno dello spazio ombreggiato alla sua sinistra.', 'Der Start braucht den schattierten Platz links davon.', 'El inicio necesita el espacio sombreado a su izquierda.', '起点左侧需要留出阴影区域。', 'スタートの左には影の部分が必要です。', '시작 지점 왼쪽에 음영 공간이 필요해요.', 'O início precisa do espaço sombreado à esquerda.'],
  'The goal toaster must be to the right of the start.': ['Le grille-pain d’arrivée doit être à droite du départ.', 'Il tostapane finale deve stare a destra della partenza.', 'Der Ziel-Toaster muss rechts vom Start stehen.', 'La tostadora meta debe estar a la derecha del inicio.', '终点烤面包机必须在起点右侧。', 'ゴールのトースターはスタートより右に置いてください。', '목표 토스터는 시작 지점 오른쪽에 있어야 해요.', 'A torradeira final deve ficar à direita do início.'],
  'That does not fit inside the level.': ['Cela ne rentre pas dans le niveau.', 'Non entra nel livello.', 'Das passt nicht ins Level.', 'No cabe en el nivel.', '放不进关卡里。', 'レベルに収まりません。', '레벨 안에 들어가지 않아요.', 'Não cabe na fase.'],
  'The start and goal can be moved, but not removed.': ['Le départ et l’arrivée peuvent être déplacés, mais pas retirés.', 'Partenza e traguardo si possono spostare, ma non rimuovere.', 'Start und Ziel lassen sich verschieben, aber nicht entfernen.', 'El inicio y la meta se pueden mover, pero no quitar.', '起点和终点可以移动，但不能移除。', 'スタートとゴールは移動できますが、削除はできません。', '시작과 목표는 옮길 수 있지만 지울 수는 없어요.', 'O início e a chegada podem ser movidos, mas não removidos.'],
  // ---- Level checks (community-rules.js) ----
  'This is not a level.': ['Ce n’est pas un niveau.', 'Questo non è un livello.', 'Das ist kein Level.', 'Esto no es un nivel.', '这不是关卡。', 'これはレベルではありません。', '레벨이 아니에요.', 'Isto não é uma fase.'],
  'This level was made with a newer version of the game.': ['Ce niveau a été créé avec une version plus récente du jeu.', 'Questo livello è stato creato con una versione più recente del gioco.', 'Dieses Level wurde mit einer neueren Spielversion erstellt.', 'Este nivel se creó con una versión más nueva del juego.', '此关卡由更新版本的游戏制作。', 'このレベルは新しいバージョンのゲームで作られています。', '이 레벨은 더 새로운 버전의 게임으로 만들어졌어요.', 'Esta fase foi feita com uma versão mais nova do jogo.'],
  'The level needs a name.': ['Le niveau a besoin d’un nom.', 'Il livello ha bisogno di un nome.', 'Das Level braucht einen Namen.', 'El nivel necesita un nombre.', '关卡需要一个名称。', 'レベルに名前が必要です。', '레벨 이름이 필요해요.', 'A fase precisa de um nome.'],
  'The level length is out of range.': ['La longueur du niveau est hors limites.', 'La lunghezza del livello è fuori dai limiti.', 'Die Levellänge liegt außerhalb des erlaubten Bereichs.', 'La longitud del nivel está fuera de rango.', '关卡长度超出范围。', 'レベルの長さが範囲外です。', '레벨 길이가 범위를 벗어났어요.', 'O comprimento da fase está fora do limite.'],
  'The target time is out of range.': ['Le temps cible est hors limites.', 'Il tempo obiettivo è fuori dai limiti.', 'Die Zielzeit liegt außerhalb des erlaubten Bereichs.', 'El tiempo objetivo está fuera de rango.', '目标时间超出范围。', '目標タイムが範囲外です。', '목표 시간이 범위를 벗어났어요.', 'O tempo-alvo está fora do limite.'],
  'The start is outside the level.': ['Le départ est hors du niveau.', 'La partenza è fuori dal livello.', 'Der Start liegt außerhalb des Levels.', 'El inicio está fuera del nivel.', '起点在关卡外。', 'スタートがレベルの外にあります。', '시작 지점이 레벨 밖에 있어요.', 'O início está fora da fase.'],
  'The goal is outside the level.': ['L’arrivée est hors du niveau.', 'Il traguardo è fuori dal livello.', 'Das Ziel liegt außerhalb des Levels.', 'La meta está fuera del nivel.', '终点在关卡外。', 'ゴールがレベルの外にあります。', '목표가 레벨 밖에 있어요.', 'A chegada está fora da fase.'],
  'The start is too close to the left edge.': ['Le départ est trop près du bord gauche.', 'La partenza è troppo vicina al bordo sinistro.', 'Der Start ist zu nah am linken Rand.', 'El inicio está demasiado cerca del borde izquierdo.', '起点离左边缘太近。', 'スタートが左端に近すぎます。', '시작 지점이 왼쪽 가장자리에 너무 가까워요.', 'O início está perto demais da borda esquerda.'],
  'The level data is damaged.': ['Les données du niveau sont endommagées.', 'I dati del livello sono danneggiati.', 'Die Leveldaten sind beschädigt.', 'Los datos del nivel están dañados.', '关卡数据已损坏。', 'レベルデータが壊れています。', '레벨 데이터가 손상됐어요.', 'Os dados da fase estão danificados.'],
  'An object is outside the level.': ['Un objet est hors du niveau.', 'Un oggetto è fuori dal livello.', 'Ein Objekt liegt außerhalb des Levels.', 'Un objeto está fuera del nivel.', '有物体在关卡外。', 'オブジェクトがレベルの外にあります。', '오브젝트가 레벨 밖에 있어요.', 'Um objeto está fora da fase.'],
  'An object has an invalid size.': ['Un objet a une taille invalide.', 'Un oggetto ha una dimensione non valida.', 'Ein Objekt hat eine ungültige Größe.', 'Un objeto tiene un tamaño no válido.', '有物体尺寸无效。', 'オブジェクトのサイズが無効です。', '오브젝트 크기가 잘못됐어요.', 'Um objeto tem tamanho inválido.'],
  'A moving object travels too far.': ['Un objet mobile va trop loin.', 'Un oggetto mobile si sposta troppo lontano.', 'Ein bewegliches Objekt fährt zu weit.', 'Un objeto móvil recorre demasiado.', '有移动物体移动距离过远。', '動くオブジェクトの移動距離が長すぎます。', '움직이는 오브젝트의 이동 거리가 너무 길어요.', 'Um objeto móvel vai longe demais.'],
  'This level is too big.': ['Ce niveau est trop grand.', 'Questo livello è troppo grande.', 'Dieses Level ist zu groß.', 'Este nivel es demasiado grande.', '此关卡过大。', 'このレベルは大きすぎます。', '이 레벨은 너무 커요.', 'Esta fase é grande demais.'],
  // ---- Online (online-leaderboard.js) ----
  'Start the game through Steam to post times, publish and like levels.': ['Lancez le jeu via Steam pour publier des temps, publier et aimer des niveaux.', 'Avvia il gioco tramite Steam per inviare tempi, pubblicare e mettere mi piace ai livelli.', 'Starte das Spiel über Steam, um Zeiten einzutragen sowie Level zu veröffentlichen und zu liken.', 'Inicia el juego desde Steam para publicar tiempos y publicar niveles o darles me gusta.', '通过 Steam 启动游戏才能提交时间、发布关卡和点赞。', 'タイムの登録やレベルの公開・いいねは、Steam から起動すると使えます。', 'Steam으로 게임을 시작해야 기록 등록, 레벨 게시와 좋아요를 할 수 있어요.', 'Inicie o jogo pela Steam para registrar tempos, publicar e curtir fases.'],
  'Start the game through Steam to play community levels.': ['Lancez le jeu via Steam pour jouer aux niveaux communautaires.', 'Avvia il gioco tramite Steam per giocare i livelli della community.', 'Starte das Spiel über Steam, um Community-Level zu spielen.', 'Inicia el juego desde Steam para jugar niveles de la comunidad.', '通过 Steam 启动游戏才能游玩社区关卡。', 'コミュニティレベルは Steam から起動すると遊べます。', 'Steam으로 게임을 시작해야 커뮤니티 레벨을 플레이할 수 있어요.', 'Inicie o jogo pela Steam para jogar fases da comunidade.'],
  'The online server is not configured.': ['Le serveur en ligne n’est pas configuré.', 'Il server online non è configurato.', 'Der Online-Server ist nicht eingerichtet.', 'El servidor en línea no está configurado.', '在线服务器尚未配置。', 'オンラインサーバーが設定されていません。', '온라인 서버가 설정되어 있지 않아요.', 'O servidor online não está configurado.'],
  'Player': ['Joueur', 'Giocatore', 'Spieler', 'Jugador', '玩家', 'プレイヤー', '플레이어', 'Jogador'],
  // ---- Race (race-mode.js, race-net.js) ----
  'Story level': ['Niveau de l’histoire', 'Livello della storia', 'Story-Level', 'Nivel de historia', '剧情关卡', 'ストーリーのレベル', '스토리 레벨', 'Fase da história'],
  'Community level': ['Niveau communautaire', 'Livello della community', 'Community-Level', 'Nivel de la comunidad', '社区关卡', 'コミュニティレベル', '커뮤니티 레벨', 'Fase da comunidade'],
  'Random level': ['Niveau aléatoire', 'Livello casuale', 'Zufälliges Level', 'Nivel aleatorio', '随机关卡', 'ランダムなレベル', '무작위 레벨', 'Fase aleatória'],
  'Multiplayer needs the online server, which is not configured.': ['Le multijoueur nécessite le serveur en ligne, qui n’est pas configuré.', 'Il multigiocatore richiede il server online, che non è configurato.', 'Mehrspieler braucht den Online-Server, der nicht eingerichtet ist.', 'El multijugador requiere el servidor en línea, que no está configurado.', '多人游戏需要在线服务器，但尚未配置。', 'マルチプレイにはオンラインサーバーが必要ですが、設定されていません。', '멀티플레이에는 온라인 서버가 필요한데 설정되어 있지 않아요.', 'O multijogador exige o servidor online, que não está configurado.'],
  'Invite a friend with a code, pick a level and race for the best time. Optionally bet crumbs.': ['Invitez un ami avec un code, choisissez un niveau et faites la course au meilleur temps. Pariez des miettes si vous voulez.', 'Invita un amico con un codice, scegli un livello e gareggia per il tempo migliore. Puoi anche scommettere briciole.', 'Lade einen Freund per Code ein, wähle ein Level und fahrt um die beste Zeit. Wer will, setzt Krümel.', 'Invita a un amigo con un código, elige un nivel y compite por el mejor tiempo. Si quieres, apuesta migas.', '用代码邀请好友，选一个关卡比拼最佳时间。也可以押注面包屑。', 'コードでフレンドを招待し、レベルを選んでベストタイムを競おう。クラムを賭けることもできます。', '코드로 친구를 초대하고 레벨을 골라 최고 기록을 겨루세요. 부스러기를 걸 수도 있어요.', 'Convide um amigo com um código, escolha uma fase e dispute o melhor tempo. Se quiser, aposte migalhas.'],
  'Race room': ['Salle de course', 'Stanza della gara', 'Rennraum', 'Sala de carrera', '竞速房间', 'レースルーム', '레이스 방', 'Sala de corrida'],
  'Joining room': ['Connexion à la salle', 'Ingresso nella stanza', 'Raum beitreten', 'Uniéndose a la sala', '正在加入房间', 'ルームに参加中', '방 참가 중', 'Entrando na sala'],
  'Send this code to a friend:': ['Envoyez ce code à un ami :', 'Invia questo codice a un amico:', 'Schick diesen Code einem Freund:', 'Envía este código a un amigo:', '把这个代码发给好友：', 'このコードをフレンドに送ろう：', '이 코드를 친구에게 보내세요:', 'Envie este código a um amigo:'],
  'Copy': ['Copier', 'Copia', 'Kopieren', 'Copiar', '复制', 'コピー', '복사', 'Copiar'],
  'Creating room…': ['Création de la salle…', 'Creazione stanza…', 'Raum wird erstellt…', 'Creando sala…', '正在创建房间…', 'ルームを作成中…', '방 만드는 중…', 'Criando sala…'],
  'Waiting for a friend to join…': ['En attente d’un ami…', 'In attesa che un amico entri…', 'Warte auf einen Freund…', 'Esperando a que se una un amigo…', '等待好友加入…', 'フレンドの参加を待っています…', '친구를 기다리는 중…', 'Esperando um amigo entrar…'],
  'Codes have 6 letters and numbers.': ['Les codes ont 6 lettres et chiffres.', 'I codici hanno 6 lettere e numeri.', 'Codes haben 6 Buchstaben und Ziffern.', 'Los códigos tienen 6 letras y números.', '代码由 6 位字母和数字组成。', 'コードは英数字6文字です。', '코드는 영문과 숫자 6자리예요.', 'Os códigos têm 6 letras e números.'],
  'Looking for the room…': ['Recherche de la salle…', 'Ricerca della stanza…', 'Suche den Raum…', 'Buscando la sala…', '正在查找房间…', 'ルームを探しています…', '방을 찾는 중…', 'Procurando a sala…'],
  'Race lobby': ['Salon de course', 'Lobby della gara', 'Renn-Lobby', 'Sala de espera', '竞速大厅', 'レースロビー', '레이스 로비', 'Saguão da corrida'],
  'Opponent': ['Adversaire', 'Avversario', 'Gegner', 'Rival', '对手', '対戦相手', '상대', 'Adversário'],
  'Time': ['Temps', 'Tempo', 'Zeit', 'Tiempo', '时间', '時間', '시간', 'Tempo'],
  'Bet (crumbs)': ['Mise (miettes)', 'Scommessa (briciole)', 'Einsatz (Krümel)', 'Apuesta (migas)', '押注（面包屑）', '賭け（クラム）', '베팅 (부스러기)', 'Aposta (migalhas)'],
  'Level': ['Niveau', 'Livello', 'Level', 'Nivel', '关卡', 'レベル', '레벨', 'Fase'],
  'Levels': ['Niveaux', 'Livelli', 'Level', 'Niveles', '关卡', 'レベル', '레벨', 'Fases'],
  'No bet': ['Pas de mise', 'Nessuna scommessa', 'Kein Einsatz', 'Sin apuesta', '不押注', '賭けなし', '베팅 없음', 'Sem aposta'],
  'Leave': ['Quitter', 'Esci', 'Verlassen', 'Salir', '离开', '退出', '나가기', 'Sair'],
  'Ready': ['Prêt', 'Pronto', 'Bereit', 'Listo', '准备', '準備OK', '준비', 'Pronto'],
  'Not ready': ['Pas prêt', 'Non pronto', 'Nicht bereit', 'No listo', '未准备', '準備中', '준비 안 됨', 'Não estou pronto'],
  '— Pick a level —': ['— Choisir un niveau —', '— Scegli un livello —', '— Level wählen —', '— Elige un nivel —', '— 选择关卡 —', '— レベルを選択 —', '— 레벨 선택 —', '— Escolha uma fase —'],
  'Level ID': ['ID du niveau', 'ID livello', 'Level-ID', 'ID del nivel', '关卡 ID', 'レベルID', '레벨 ID', 'ID da fase'],
  'Load': ['Charger', 'Carica', 'Laden', 'Cargar', '加载', '読み込む', '불러오기', 'Carregar'],
  'Or by ID': ['Ou par ID', 'Oppure tramite ID', 'Oder per ID', 'O por ID', '或通过 ID', 'またはIDで', '또는 ID로', 'Ou por ID'],
  '🎲 Reroll': ['🎲 Relancer', '🎲 Ritira', '🎲 Neu würfeln', '🎲 Volver a tirar', '🎲 重新随机', '🎲 振り直す', '🎲 다시 뽑기', '🎲 Sortear de novo'],
  'Could not load this level.': ['Impossible de charger ce niveau.', 'Impossibile caricare questo livello.', 'Dieses Level konnte nicht geladen werden.', 'No se pudo cargar este nivel.', '无法加载此关卡。', 'このレベルを読み込めませんでした。', '이 레벨을 불러올 수 없어요.', 'Não foi possível carregar esta fase.'],
  '🎲 Surprise! Revealed at the start': ['🎲 Surprise ! Révélé au départ', '🎲 Sorpresa! Svelato alla partenza', '🎲 Überraschung! Wird beim Start enthüllt', '🎲 ¡Sorpresa! Se revela al empezar', '🎲 惊喜！开始时揭晓', '🎲 お楽しみ！スタート時に公開', '🎲 깜짝! 시작할 때 공개', '🎲 Surpresa! Revelada na largada'],
  '🎲 Picking a level…': ['🎲 Choix d’un niveau…', '🎲 Scelta del livello…', '🎲 Level wird gewählt…', '🎲 Eligiendo un nivel…', '🎲 正在挑选关卡…', '🎲 レベルを選んでいます…', '🎲 레벨 고르는 중…', '🎲 Escolhendo uma fase…'],
  'Not picked yet': ['Pas encore choisi', 'Non ancora scelto', 'Noch nicht gewählt', 'Aún sin elegir', '尚未选择', '未選択', '아직 선택 안 함', 'Ainda não escolhida'],
  'The random level': ['Le niveau aléatoire', 'Il livello casuale', 'Das zufällige Level', 'El nivel aleatorio', '随机关卡', 'ランダムなレベル', '무작위 레벨', 'A fase aleatória'],
  'This level': ['Ce niveau', 'Questo livello', 'Dieses Level', 'Este nivel', '此关卡', 'このレベル', '이 레벨', 'Esta fase'],
  'Loading the level…': ['Chargement du niveau…', 'Caricamento del livello…', 'Level wird geladen…', 'Cargando el nivel…', '正在加载关卡…', 'レベルを読み込み中…', '레벨 불러오는 중…', 'Carregando a fase…'],
  'GO!': ['PARTEZ !', 'VIA!', 'LOS!', '¡YA!', '开始！', 'GO！', '출발!', 'JÁ!'],
  'TIME!': ['TEMPS ÉCOULÉ !', 'TEMPO!', 'ZEIT!', '¡TIEMPO!', '时间到！', 'タイムアップ！', '시간 종료!', 'TEMPO!'],
  'You win!': ['Vous gagnez !', 'Hai vinto!', 'Du gewinnst!', '¡Ganas!', '你赢了！', 'あなたの勝ち！', '승리!', 'Você venceu!'],
  'You lose': ['Vous perdez', 'Hai perso', 'Du verlierst', 'Pierdes', '你输了', 'あなたの負け', '패배', 'Você perdeu'],
  'Draw': ['Égalité', 'Pareggio', 'Unentschieden', 'Empate', '平局', '引き分け', '무승부', 'Empate'],
  'You': ['Vous', 'Tu', 'Du', 'Tú', '你', 'あなた', '나', 'Você'],
  'Bet refunded': ['Mise remboursée', 'Scommessa rimborsata', 'Einsatz erstattet', 'Apuesta devuelta', '押注已退还', '賭け金を返却', '베팅 환불', 'Aposta devolvida'],
  'Viewing results…': ['Consultation des résultats…', 'Visualizzazione risultati…', 'Ergebnisse werden angesehen…', 'Viendo resultados…', '正在查看结果…', '結果を確認中…', '결과 보는 중…', 'Vendo resultados…'],
  'No multiplayer server is configured.': ['Aucun serveur multijoueur n’est configuré.', 'Nessun server multigiocatore configurato.', 'Kein Mehrspieler-Server eingerichtet.', 'No hay servidor multijugador configurado.', '尚未配置多人游戏服务器。', 'マルチプレイサーバーが設定されていません。', '멀티플레이 서버가 설정되어 있지 않아요.', 'Nenhum servidor multijogador configurado.'],
  'Multiplayer server is unreachable.': ['Le serveur multijoueur est injoignable.', 'Il server multigiocatore non è raggiungibile.', 'Der Mehrspieler-Server ist nicht erreichbar.', 'No se puede contactar con el servidor multijugador.', '无法连接多人游戏服务器。', 'マルチプレイサーバーに接続できません。', '멀티플레이 서버에 연결할 수 없어요.', 'O servidor multijogador está inacessível.'],
  'That room does not exist anymore.': ['Cette salle n’existe plus.', 'Questa stanza non esiste più.', 'Diesen Raum gibt es nicht mehr.', 'Esa sala ya no existe.', '该房间已不存在。', 'そのルームはもう存在しません。', '그 방은 더 이상 없어요.', 'Essa sala não existe mais.'],
  'That room is already full.': ['Cette salle est déjà pleine.', 'Questa stanza è già piena.', 'Dieser Raum ist schon voll.', 'Esa sala ya está llena.', '该房间已满。', 'そのルームは満員です。', '그 방은 이미 꽉 찼어요.', 'Essa sala já está cheia.'],
  'Connecting to host…': ['Connexion à l’hôte…', 'Connessione all’host…', 'Verbinde mit dem Host…', 'Conectando con el anfitrión…', '正在连接房主…', 'ホストに接続中…', '호스트에 연결 중…', 'Conectando ao anfitrião…'],
  'Could not connect. One of your networks may block direct connections.': ['Connexion impossible. L’un de vos réseaux bloque peut-être les connexions directes.', 'Impossibile connettersi. Una delle vostre reti potrebbe bloccare le connessioni dirette.', 'Verbindung fehlgeschlagen. Eines eurer Netzwerke blockiert vielleicht direkte Verbindungen.', 'No se pudo conectar. Puede que una de vuestras redes bloquee las conexiones directas.', '无法连接。你们其中一方的网络可能阻止了直接连接。', '接続できませんでした。どちらかのネットワークが直接接続をブロックしている可能性があります。', '연결할 수 없어요. 한쪽 네트워크가 직접 연결을 막고 있을 수 있어요.', 'Não foi possível conectar. Uma das redes pode bloquear conexões diretas.'],
  'Connection lost.': ['Connexion perdue.', 'Connessione persa.', 'Verbindung verloren.', 'Conexión perdida.', '连接已断开。', '接続が切れました。', '연결이 끊겼어요.', 'Conexão perdida.'],
  'Nobody joined in time. Make a new room.': ['Personne n’a rejoint à temps. Créez une nouvelle salle.', 'Nessuno è entrato in tempo. Crea una nuova stanza.', 'Niemand ist rechtzeitig beigetreten. Erstelle einen neuen Raum.', 'Nadie se unió a tiempo. Crea una sala nueva.', '没有人及时加入。请新建房间。', '時間内に誰も参加しませんでした。新しいルームを作ってください。', '제시간에 아무도 들어오지 않았어요. 새 방을 만드세요.', 'Ninguém entrou a tempo. Crie uma nova sala.'],
  'Friend found, connecting…': ['Ami trouvé, connexion…', 'Amico trovato, connessione…', 'Freund gefunden, verbinde…', 'Amigo encontrado, conectando…', '已找到好友，正在连接…', 'フレンドが見つかりました。接続中…', '친구를 찾았어요, 연결 중…', 'Amigo encontrado, conectando…'],
  // ---- Key names (settings.js) ----
  'Space': ['Espace', 'Spazio', 'Leertaste', 'Espacio', '空格', 'スペース', '스페이스', 'Espaço'],
  'Enter': ['Entrée', 'Invio', 'Eingabe', 'Intro', '回车', 'Enter', '엔터', 'Enter'],
  'Tab': ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', '탭', 'Tab'],
  'Backspace': ['Retour arrière', 'Backspace', 'Rücktaste', 'Retroceso', '退格', 'Backspace', '백스페이스', 'Backspace'],
  'Esc': ['Échap', 'Esc', 'Esc', 'Esc', 'Esc', 'Esc', 'Esc', 'Esc'],
  'Left Shift': ['Maj gauche', 'Maiusc sinistro', 'Umschalt links', 'Mayús izquierda', '左 Shift', '左Shift', '왼쪽 Shift', 'Shift esquerdo'],
  'Right Shift': ['Maj droite', 'Maiusc destro', 'Umschalt rechts', 'Mayús derecha', '右 Shift', '右Shift', '오른쪽 Shift', 'Shift direito'],
  'Left Ctrl': ['Ctrl gauche', 'Ctrl sinistro', 'Strg links', 'Ctrl izquierdo', '左 Ctrl', '左Ctrl', '왼쪽 Ctrl', 'Ctrl esquerdo'],
  'Right Ctrl': ['Ctrl droite', 'Ctrl destro', 'Strg rechts', 'Ctrl derecho', '右 Ctrl', '右Ctrl', '오른쪽 Ctrl', 'Ctrl direito'],
  'Left Alt': ['Alt gauche', 'Alt sinistro', 'Alt links', 'Alt izquierdo', '左 Alt', '左Alt', '왼쪽 Alt', 'Alt esquerdo'],
  'Right Alt': ['Alt droite', 'Alt destro', 'Alt rechts', 'Alt derecho', '右 Alt', '右Alt', '오른쪽 Alt', 'Alt direito'],
  'Left Win': ['Win gauche', 'Win sinistro', 'Win links', 'Win izquierdo', '左 Win', '左Win', '왼쪽 Win', 'Win esquerdo'],
  'Right Win': ['Win droite', 'Win destro', 'Win rechts', 'Win derecho', '右 Win', '右Win', '오른쪽 Win', 'Win direito'],
  'Caps Lock': ['Verr. Maj', 'Bloc Maiusc', 'Feststelltaste', 'Bloq Mayús', '大写锁定', 'Caps Lock', 'Caps Lock', 'Caps Lock'],
};

const WORDS = {
  level: ['Niveau', 'Livello', 'Level', 'Nivel', '关卡', 'レベル', '레벨', 'Fase'],
  crumbs: ['Miettes', 'Briciole', 'Krümel', 'Migas', '面包屑', 'クラム', '부스러기', 'Migalhas'],
  yourTime: ['Votre temps', 'Il tuo tempo', 'Deine Zeit', 'Tu tiempo', '你的时间', 'あなたのタイム', '내 기록', 'Seu tempo'],
  sec: ['s', 's', 'Sek.', 's', '秒', '秒', '초', 's'],
  best: ['Record', 'Record', 'Bestzeit', 'Récord', '最佳', 'ベスト', '최고', 'Recorde'],
  quality: ['qualité du toast', 'qualità del toast', 'Toastqualität', 'calidad de tostada', '吐司品质', 'トースト品質', '토스트 품질', 'qualidade da torrada'],
  target: ['Objectif', 'Obiettivo', 'Ziel', 'Objetivo', '目标', '目標', '목표', 'Meta'],
  soon: ['arrive bientôt.', 'arriverà presto.', 'kommt bald.', 'llegará pronto.', '即将推出。', '近日公開。', '곧 출시됩니다.', 'chega em breve.'],
  bestDistance: ['Record', 'Record', 'Rekord', 'Récord', '最佳', 'ベスト', '최고', 'Recorde'],
  yourDistance: ['Votre distance', 'La tua distanza', 'Deine Distanz', 'Tu distancia', '你的距离', 'あなたの距離', '내 거리', 'Sua distância'],
  time: ['Temps', 'Tempo', 'Zeit', 'Tiempo', '时间', 'タイム', '시간', 'Tempo'],
  top100: ['Top 100', 'Top 100', 'Top 100', 'Top 100', '前 100 名', 'トップ100', '상위 100', 'Top 100'],
  firstClear: ['Première réussite', 'Primo completamento', 'Erster Abschluss', 'Primera victoria', '首次通关', '初クリア', '첫 클리어', 'Primeira vitória'],
  beatDev: ['Temps du développeur battu', 'Tempo dello sviluppatore battuto', 'Entwicklerzeit geschlagen', 'Tiempo del desarrollador superado', '击败开发者时间', '開発者タイム突破', '개발자 기록 돌파', 'Tempo do desenvolvedor batido'],
  beatCreator: ['Temps du créateur battu', 'Tempo del creatore battuto', 'Erstellerzeit geschlagen', 'Tiempo del creador superado', '击败创作者时间', '作者タイム突破', '제작자 기록 돌파', 'Tempo do criador batido'],
  creatorTime: ['Temps du créateur', 'Tempo del creatore', 'Erstellerzeit', 'Tiempo del creador', '创作者时间', '作者タイム', '제작자 기록', 'Tempo do criador'],
  cleared: ['réussi', 'completato', 'geschafft', 'superado', '通关', 'クリア', '클리어', 'concluído'],
  rank: ['Rang', 'Posizione', 'Platz', 'Puesto', '排名', '順位', '순위', 'Posição'],
  newBest: ['Nouveau record', 'Nuovo record', 'Neue Bestzeit', 'Nuevo récord', '新纪录', '新記録', '신기록', 'Novo recorde'],
  survive: ['SURVIVEZ {n} SECONDES', 'SOPRAVVIVI {n} SECONDI', 'ÜBERLEBE {n} SEKUNDEN', 'SOBREVIVE {n} SEGUNDOS', '存活 {n} 秒', '{n}秒間生き延びろ', '{n}초 동안 살아남으세요', 'SOBREVIVA {n} SEGUNDOS'],
};

let current = 'en';
try { current = localStorage.getItem(STORAGE_KEY) || 'en'; } catch { /* storage blocked */ }
if (!LANGUAGES.some((l) => l.code === current)) current = 'en';

const idx = () => CODES.indexOf(current);
const word = (key) => WORDS[key][idx()];

const PATTERNS = [
  [/^Level (\d+)$/, (m) => `${word('level')} ${m[1]}`],
  [/^Crumbs: (.+)$/, (m) => `${word('crumbs')}: ${m[1]}`],
  [/^Your time: (.+) sec$/, (m) => `${word('yourTime')}: ${m[1]} ${word('sec')}`],
  [/^Best: (.+) Sec$/, (m) => `${word('best')}: ${m[1]} ${word('sec')}`],
  [/^([\d:.]+) [Ss]ec$/, (m) => `${m[1]} ${word('sec')}`],
  [/^([\d.]+)% toast quality · Target: ([\d:.]+)s$/, (m) => `${m[1]}% ${word('quality')} · ${word('target')}: ${m[2]}${word('sec') === 's' ? 's' : ' ' + word('sec')}`],
  [/^\+(.+) Crumbs$/, (m) => `+${m[1]} ${word('crumbs')}`],
  [/^(.+) is coming soon\.$/, (m) => `${translate(m[1])} ${word('soon')}`],
  [/^Top 100 times$/, () => word('top100')],
  [/^Top 100 distances$/, () => word('top100')],
  [/^Your distance: (\d+) m$/, (m) => `${word('yourDistance')}: ${m[1]} m`],
  [/^Best: (\d+) m$/, (m) => `${word('bestDistance')}: ${m[1]} m`],
  [/^Time: ([\d:.]+)s$/, (m) => `${word('time')}: ${m[1]}${word('sec') === 's' ? 's' : ' ' + word('sec')}`],
  [/^First clear \+(\d+) crumbs$/, (m) => `${word('firstClear')} +${m[1]} ${word('crumbs')}`],
  [/^Beat the dev time \+(\d+) crumbs$/, (m) => `${word('beatDev')} +${m[1]} ${word('crumbs')}`],
  [/^Beat the creator time \+(\d+) crumbs$/, (m) => `${word('beatCreator')} +${m[1]} ${word('crumbs')}`],
  [/^(\d+)% cleared$/, (m) => `${m[1]}% ${word('cleared')}`],
  [/^Rank #(\d+) \+(\d+) crumbs$/, (m) => `${word('rank')} #${m[1]} +${m[2]} ${word('crumbs')}`],
  [/^Creator time: ([\d:.]+)s$/, (m) => `${word('creatorTime')}: ${m[1]}${word('sec') === 's' ? 's' : ' ' + word('sec')}`],
  [/^New best \+(\d+) crumbs$/, (m) => `${word('newBest')} +${m[1]} ${word('crumbs')}`],
  [/^SURVIVE (\d+) SECONDS$/, (m) => word('survive').replace('{n}', m[1])],
  // Lines with numbers or names in them: {1}, {2}, … are the captured parts.
  ...[
    [/^Your levels got 1 new like: \+(\d+) crumbs!$/, ['Vos niveaux ont reçu 1 nouveau « j’aime » : +{1} miettes !', 'I tuoi livelli hanno ricevuto 1 nuovo mi piace: +{1} briciole!', 'Deine Level haben 1 neues Like bekommen: +{1} Krümel!', 'Tus niveles recibieron 1 me gusta nuevo: ¡+{1} migas!', '你的关卡收到 1 个新赞：+{1} 面包屑！', 'あなたのレベルに新しいいいねが 1 件：+{1} クラム！', '내 레벨에 새 좋아요 1개: +{1} 부스러기!', 'Suas fases ganharam 1 nova curtida: +{1} migalhas!']],
    [/^Your levels got (\d+) new likes: \+(\d+) crumbs!$/, ['Vos niveaux ont reçu {1} nouveaux « j’aime » : +{2} miettes !', 'I tuoi livelli hanno ricevuto {1} nuovi mi piace: +{2} briciole!', 'Deine Level haben {1} neue Likes bekommen: +{2} Krümel!', 'Tus niveles recibieron {1} me gusta nuevos: ¡+{2} migas!', '你的关卡收到 {1} 个新赞：+{2} 面包屑！', 'あなたのレベルに新しいいいねが {1} 件：+{2} クラム！', '내 레벨에 새 좋아요 {1}개: +{2} 부스러기!', 'Suas fases ganharam {1} novas curtidas: +{2} migalhas!']],
    [/^Slot (\d+) unlocked! You can publish (\d+) levels now\.$/, ['Emplacement {1} débloqué ! Vous pouvez publier {2} niveaux.', 'Slot {1} sbloccato! Ora puoi pubblicare {2} livelli.', 'Platz {1} freigeschaltet! Du kannst jetzt {2} Level veröffentlichen.', '¡Espacio {1} desbloqueado! Ya puedes publicar {2} niveles.', '栏位 {1} 已解锁！现在可以发布 {2} 个关卡。', '枠 {1} を解放！{2} 個のレベルを公開できます。', '슬롯 {1} 해금! 이제 레벨을 {2}개 게시할 수 있어요.', 'Espaço {1} desbloqueado! Agora você pode publicar {2} fases.']],
    [/^Slot (\d+) unlocks at (\d+) likes on your levels \(you have (\d+) ♥\)$/, ['L’emplacement {1} se débloque à {2} « j’aime » sur vos niveaux (vous en avez {3} ♥)', 'Lo slot {1} si sblocca con {2} mi piace sui tuoi livelli (ne hai {3} ♥)', 'Platz {1} wird bei {2} Likes auf deinen Leveln frei (du hast {3} ♥)', 'El espacio {1} se desbloquea con {2} me gusta en tus niveles (tienes {3} ♥)', '你的关卡获得 {2} 个赞时解锁栏位 {1}（当前 {3} ♥）', 'レベルのいいねが {2} 件で枠 {1} を解放（現在 {3} ♥）', '내 레벨 좋아요 {2}개에서 슬롯 {1} 해금 (현재 {3} ♥)', 'O espaço {1} desbloqueia com {2} curtidas nas suas fases (você tem {3} ♥)']],
    [/^All (\d+) publish slots are used\. Unlock another one above\.$/, ['Les {1} emplacements de publication sont utilisés. Débloquez-en un autre ci-dessus.', 'Tutti i {1} slot di pubblicazione sono occupati. Sbloccane un altro qui sopra.', 'Alle {1} Veröffentlichungsplätze sind belegt. Schalte oben einen weiteren frei.', 'Los {1} espacios de publicación están ocupados. Desbloquea otro arriba.', '{1} 个发布栏位已用完。请在上方解锁新的栏位。', '公開枠 {1} 個がすべて使用中です。上で新しい枠を解放してください。', '게시 슬롯 {1}개를 모두 사용 중이에요. 위에서 하나 더 해금하세요.', 'Todos os {1} espaços de publicação estão em uso. Desbloqueie outro acima.']],
    [/^You have (\d+) crumbs\.$/, ['Vous avez {1} miettes.', 'Hai {1} briciole.', 'Du hast {1} Krümel.', 'Tienes {1} migas.', '你有 {1} 面包屑。', '{1} クラム持っています。', '부스러기 {1}개를 가지고 있어요.', 'Você tem {1} migalhas.']],
    [/^Playing as ([^·]+)$/, ['Joueur : {1}', 'Giochi come {1}', 'Spielst als {1}', 'Juegas como {1}', '当前玩家：{1}', 'プレイヤー：{1}', '플레이어: {1}', 'Jogando como {1}']],
    [/^Published (\S+)\/(\d+)$/, ['Publiés {1}/{2}', 'Pubblicati {1}/{2}', 'Veröffentlicht {1}/{2}', 'Publicados {1}/{2}', '已发布 {1}/{2}', '公開中 {1}/{2}', '게시 {1}/{2}', 'Publicadas {1}/{2}']],
    [/^Level ID (\w+)$/, ['ID du niveau {1}', 'ID livello {1}', 'Level-ID {1}', 'ID del nivel {1}', '关卡 ID {1}', 'レベルID {1}', '레벨 ID {1}', 'ID da fase {1}']],
    [/^Cleared in ([\d:.]+s?)$/, ['Réussi en {1}', 'Completato in {1}', 'Geschafft in {1}', 'Superado en {1}', '通关用时 {1}', '{1} でクリア', '{1} 만에 클리어', 'Concluída em {1}']],
    [/^Creator time: ([\d:.]+)$/, ['Temps du créateur : {1}', 'Tempo del creatore: {1}', 'Erstellerzeit: {1}', 'Tiempo del creador: {1}', '创作者时间：{1}', '作者タイム：{1}', '제작자 기록: {1}', 'Tempo do criador: {1}']],
    [/^Watching (.+)'s run$/, ['Course de {1}', 'Corsa di {1}', 'Lauf von {1}', 'Recorrido de {1}', '正在观看 {1} 的跑图', '{1} のランを観戦中', '{1}의 플레이 관전 중', 'Assistindo à corrida de {1}']],
    [/^A toast pack costs (\d+) crumbs\.$/, ['Un pack de toasts coûte {1} miettes.', 'Un pacchetto di toast costa {1} briciole.', 'Ein Toastpaket kostet {1} Krümel.', 'Un paquete de tostadas cuesta {1} migas.', '一个吐司包需要 {1} 面包屑。', 'トーストパックは {1} クラムです。', '토스트 팩은 부스러기 {1}개예요.', 'Um pacote de torradas custa {1} migalhas.']],
    [/^Podium places held: (\d+) gold$/, ['Places sur le podium : {1} or', 'Posti sul podio: {1} oro', 'Podestplätze: {1} Gold', 'Puestos de podio: {1} oro', '领奖台名次：{1} 金', '表彰台：金 {1}', '시상대 순위: 금 {1}', 'Lugares no pódio: {1} ouro']],
    [/^(\d+) silver$/, ['{1} argent', '{1} argento', '{1} Silber', '{1} plata', '{1} 银', '銀 {1}', '은 {1}', '{1} prata']],
    [/^(\d+) bronze$/, ['{1} bronze', '{1} bronzo', '{1} Bronze', '{1} bronce', '{1} 铜', '銅 {1}', '동 {1}', '{1} bronze']],
    [/^(\d+) community$/, ['{1} communauté', '{1} community', '{1} Community', '{1} comunidad', '{1} 社区', 'コミュニティ {1}', '커뮤니티 {1}', '{1} comunidade']],
    [/^You need (\d+) crumbs for this bet\.$/, ['Il vous faut {1} miettes pour cette mise.', 'Ti servono {1} briciole per questa scommessa.', 'Für diesen Einsatz brauchst du {1} Krümel.', 'Necesitas {1} migas para esta apuesta.', '这次押注需要 {1} 面包屑。', 'この賭けには {1} クラム必要です。', '이 베팅에는 부스러기 {1}개가 필요해요.', 'Você precisa de {1} migalhas para esta aposta.']],
    [/^Winner takes (\d+) crumbs\. A draw refunds both bets\. Leaving the race forfeits your bet\.$/, ['Le gagnant remporte {1} miettes. Une égalité rembourse les deux mises. Quitter la course fait perdre votre mise.', 'Il vincitore prende {1} briciole. Il pareggio rimborsa entrambe le scommesse. Lasciare la gara fa perdere la scommessa.', 'Der Sieger bekommt {1} Krümel. Bei Unentschieden gibt es beide Einsätze zurück. Wer das Rennen verlässt, verliert seinen Einsatz.', 'El ganador se lleva {1} migas. Un empate devuelve ambas apuestas. Abandonar la carrera hace perder tu apuesta.', '胜者赢得 {1} 面包屑。平局双方退还押注。中途离开将失去押注。', '勝者は {1} クラムを獲得。引き分けなら両者に返却。途中で抜けると賭け金を失います。', '승자가 부스러기 {1}개를 가져가요. 무승부면 둘 다 환불. 레이스를 나가면 베팅을 잃어요.', 'O vencedor leva {1} migalhas. Empate devolve as duas apostas. Sair da corrida perde a aposta.']],
    [/^0 = no bet\. Max (\d+) \(what you both can pay\)\. Story levels up to (\d+) are open for both of you\.$/, ['0 = pas de mise. Max {1} (ce que vous pouvez payer tous les deux). Les niveaux de l’histoire jusqu’au {2} sont ouverts pour vous deux.', '0 = nessuna scommessa. Max {1} (quanto potete pagare entrambi). I livelli della storia fino al {2} sono aperti per entrambi.', '0 = kein Einsatz. Max. {1} (was ihr beide zahlen könnt). Story-Level bis {2} sind für euch beide offen.', '0 = sin apuesta. Máx. {1} (lo que ambos podéis pagar). Los niveles de historia hasta el {2} están abiertos para los dos.', '0 = 不押注。最多 {1}（双方都付得起的数额）。剧情关卡 {2} 及之前对你们都已开放。', '0 = 賭けなし。最大 {1}（2人とも払える額）。ストーリーはレベル {2} まで2人とも遊べます。', '0 = 베팅 없음. 최대 {1} (둘 다 낼 수 있는 만큼). 스토리 레벨 {2}까지 둘 다 열려 있어요.', '0 = sem aposta. Máx. {1} (o que os dois podem pagar). Fases da história até a {2} estão abertas para os dois.']],
    [/^(.+) picks the level, time and bet\.$/, ['{1} choisit le niveau, le temps et la mise.', '{1} sceglie livello, tempo e scommessa.', '{1} wählt Level, Zeit und Einsatz.', '{1} elige el nivel, el tiempo y la apuesta.', '{1} 选择关卡、时间和押注。', '{1} がレベル・時間・賭けを決めます。', '{1}님이 레벨, 시간, 베팅을 정해요.', '{1} escolhe a fase, o tempo e a aposta.']],
    [/^(.+) is back in the lobby\.$/, ['{1} est de retour dans le salon.', '{1} è tornato nella lobby.', '{1} ist zurück in der Lobby.', '{1} volvió a la sala.', '{1} 回到了大厅。', '{1} がロビーに戻りました。', '{1}님이 로비로 돌아왔어요.', '{1} voltou ao saguão.']],
    [/^New best ([\d:.]+s?)!$/, ['Nouveau record {1} !', 'Nuovo record {1}!', 'Neue Bestzeit {1}!', '¡Nuevo récord {1}!', '新纪录 {1}！', '新記録 {1}！', '신기록 {1}!', 'Novo recorde {1}!']],
    [/^Community level (\w+)$/, ['Niveau communautaire {1}', 'Livello della community {1}', 'Community-Level {1}', 'Nivel de la comunidad {1}', '社区关卡 {1}', 'コミュニティレベル {1}', '커뮤니티 레벨 {1}', 'Fase da comunidade {1}']],
    [/^(The random level|This level) could not be loaded: (.+)$/, ['{1t} n’a pas pu être chargé : {2t}', '{1t}: impossibile caricarlo: {2t}', '{1t} konnte nicht geladen werden: {2t}', '{1t} no se pudo cargar: {2t}', '{1t}无法加载：{2t}', '{1t}を読み込めませんでした：{2t}', '{1t}을(를) 불러올 수 없어요: {2t}', '{1t} não pôde ser carregada: {2t}']],
    [/^(.+) selected: drag or use the arrow keys to move it, Delete removes it\.$/, ['Sélection : {1t}. Glissez ou utilisez les flèches pour le déplacer, Suppr le retire.', 'Selezionato: {1t}. Trascina o usa le frecce per spostarlo, Canc lo rimuove.', '{1t} ausgewählt: ziehen oder mit den Pfeiltasten bewegen, Entf entfernt es.', 'Seleccionado: {1t}. Arrastra o usa las flechas para moverlo, Supr lo quita.', '已选中{1t}：拖动或用方向键移动，Delete 删除。', '{1t}を選択中：ドラッグか矢印キーで移動、Delete で削除。', '{1t} 선택됨: 드래그하거나 방향키로 옮기고, Delete로 삭제.', 'Selecionado: {1t}. Arraste ou use as setas para mover, Delete remove.']],
    [/^(.+) selected: drag or use the arrow keys to move it\.$/, ['Sélection : {1t}. Glissez ou utilisez les flèches pour le déplacer.', 'Selezionato: {1t}. Trascina o usa le frecce per spostarlo.', '{1t} ausgewählt: ziehen oder mit den Pfeiltasten bewegen.', 'Seleccionado: {1t}. Arrastra o usa las flechas para moverlo.', '已选中{1t}：拖动或用方向键移动。', '{1t}を選択中：ドラッグか矢印キーで移動。', '{1t} 선택됨: 드래그하거나 방향키로 옮기세요.', 'Selecionado: {1t}. Arraste ou use as setas para mover.']],
    [/^(.+) placed\.$/, ['Placé : {1t}.', 'Posizionato: {1t}.', '{1t} platziert.', 'Colocado: {1t}.', '已放置{1t}。', '{1t}を配置しました。', '{1t} 배치됨.', 'Colocado: {1t}.']],
    [/^(.+) removed\.$/, ['Retiré : {1t}.', 'Rimosso: {1t}.', '{1t} entfernt.', 'Quitado: {1t}.', '已移除{1t}。', '{1t}を削除しました。', '{1t} 제거됨.', 'Removido: {1t}.']],
    [/^(\d+) long$/, ['{1} de long', '{1} di lunghezza', '{1} lang', '{1} de largo', '长 {1}', '長さ {1}', '길이 {1}', '{1} de comprimento']],
    [/^(\d+) tall$/, ['{1} de haut', '{1} di altezza', '{1} hoch', '{1} de alto', '高 {1}', '高さ {1}', '높이 {1}', '{1} de altura']],
    [/^moves (\d+)$/, ['se déplace de {1}', 'si sposta di {1}', 'bewegt sich {1}', 'se mueve {1}', '移动 {1}', '移動 {1}', '이동 {1}', 'move {1}']],
    [/^Objects (\d+)$/, ['Objets {1}', 'Oggetti {1}', 'Objekte {1}', 'Objetos {1}', '物体 {1}', 'オブジェクト {1}', '오브젝트 {1}', 'Objetos {1}']],
    [/^Size ([\d.]+\/[\d.]+) KB$/, ['Taille {1} Ko', 'Dimensione {1} KB', 'Größe {1} KB', 'Tamaño {1} KB', '大小 {1} KB', 'サイズ {1} KB', '크기 {1} KB', 'Tamanho {1} KB']],
    [/^(.+) equipped!$/, ['Équipé : {1t} !', 'Equipaggiato: {1t}!', '{1t} ausgerüstet!', '¡Equipado: {1t}!', '已装备{1t}！', '{1t}を装備しました！', '{1t} 장착!', 'Equipado: {1t}!']],
    [/^Someone beat your time: (.+) lost, now using (.+)\.$/, ['Quelqu’un a battu votre temps : {1t} perdue, vous utilisez maintenant : {2t}.', 'Qualcuno ha battuto il tuo tempo: {1t} persa, ora usi {2t}.', 'Jemand hat deine Zeit geschlagen: {1t} verloren, jetzt mit {2t}.', 'Alguien superó tu tiempo: perdiste {1t}, ahora usas {2t}.', '有人打破了你的时间：失去{1t}，现在使用{2t}。', '誰かがあなたのタイムを更新：{1t}を失い、{2t}に変わりました。', '누군가 내 기록을 깼어요: {1t}을(를) 잃고 이제 {2t} 사용 중.', 'Alguém bateu seu tempo: {1t} perdida, agora usando {2t}.']],
    [/^(Multiplayer server|The online server) returned an invalid response \((\d+)\)\.$/, ['Le serveur a renvoyé une réponse invalide ({2}).', 'Il server ha restituito una risposta non valida ({2}).', 'Der Server hat eine ungültige Antwort geliefert ({2}).', 'El servidor devolvió una respuesta no válida ({2}).', '服务器返回了无效响应（{2}）。', 'サーバーから無効な応答がありました（{2}）。', '서버가 잘못된 응답을 보냈어요 ({2}).', 'O servidor retornou uma resposta inválida ({2}).']],
    [/^(?:Multiplayer|Online) request failed \((\d+)\)\.$/, ['La requête a échoué ({1}).', 'Richiesta non riuscita ({1}).', 'Anfrage fehlgeschlagen ({1}).', 'La solicitud falló ({1}).', '请求失败（{1}）。', 'リクエストに失敗しました（{1}）。', '요청 실패 ({1}).', 'A solicitação falhou ({1}).']],
    [/^(.+) \(([A-Z0-9])\)$/, ['{1t} ({2})', '{1t} ({2})', '{1t} ({2})', '{1t} ({2})', '{1t} ({2})', '{1t} ({2})', '{1t} ({2})', '{1t} ({2})']],
    // An achievement's popup line: "<name> +25 crumbs".
    [/^(.+) \+(\d+) crumbs$/, ['{1t} +{2} miettes', '{1t} +{2} briciole', '{1t} +{2} Krümel', '{1t} +{2} migas', '{1t} +{2} 面包屑', '{1t} +{2} クラム', '{1t} +{2} 부스러기', '{1t} +{2} migalhas']],
  ].map(([re, forms]) => [re, (m) => fill(forms[idx()], m)]),
];

// "{2}" is a captured part as is, "{2t}" the same part translated.
function fill(form, m) {
  let unknown = false;
  const out = form.replace(/\{(\d+)(t?)\}/g, (_, n, tr) => {
    const part = m[Number(n)];
    if (!tr) return part;
    const translated = translate(part);
    if (translated === part && !RAW[part]) unknown = true;
    return translated;
  });
  return unknown ? null : out; // an unknown name: leave the whole line in English
}

const CJK = () => current === 'zh' || current === 'ja';

function translate(text) {
  if (current === 'en' || !text) return text;
  const row = RAW[text];
  if (row) return row[idx()];
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    if (m) { const out = fn(m); if (out != null) return out; }
  }
  // Compound strings such as "Level 3 · Top 100 times · Local · This device".
  if (text.includes(' · ')) {
    const parts = text.split(' · ');
    const out = parts.map((p) => translate(p));
    if (out.some((p, i) => p !== parts[i])) return out.join(' · ');
  }
  // Several sentences glued together ("<hint> Click an existing object…",
  // "<server error> You can still play levels from a code."): translate each.
  const sentences = text.split(/(?<=[.!?…])\s+(?=\S)/);
  if (sentences.length > 1) {
    const out = sentences.map((s) => translate(s));
    if (out.some((s, i) => s !== sentences[i])) return out.join(CJK() ? '' : ' ');
  }
  // "Label: hint" (builder tool tips and hints).
  const colon = text.indexOf(': ');
  if (colon > 0) {
    const head = translate(text.slice(0, colon));
    const tail = translate(text.slice(colon + 2));
    if (head !== text.slice(0, colon) && tail !== text.slice(colon + 2)) return `${head}${CJK() ? '：' : current === 'fr' ? ' : ' : ': '}${tail}`;
  }
  return text;
}

/** Translate a single English string (for canvas text). */
export function t(text) { return translate(text); }
export function getLanguage() { return current; }

// ---- DOM translation ----------------------------------------------------
const textOriginals = new Map(); // Text node -> { orig, shown }
const attrOriginals = new Map(); // Element -> { attr: { orig, shown } }
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

function applyText(node, orig) {
  const trimmed = orig.trim();
  const translated = trimmed ? orig.replace(trimmed, translate(trimmed)) : orig;
  textOriginals.set(node, { orig, shown: translated });
  if (node.data !== translated) node.data = translated;
}

function processText(node) {
  if (node.parentElement && /^(SCRIPT|STYLE)$/.test(node.parentElement.tagName)) return;
  // Player-made text (level names, player names) is marked translate="no".
  if (node.parentElement?.closest('[translate="no"]')) return;
  const rec = textOriginals.get(node);
  if (rec && rec.shown === node.data) return; // our own write
  applyText(node, node.data);
}

function processAttr(el, attr) {
  const value = el.getAttribute(attr);
  if (value == null) return;
  const recs = attrOriginals.get(el) || {};
  const rec = recs[attr];
  if (rec && rec.shown === value) return;
  const shown = translate(value);
  recs[attr] = { orig: value, shown };
  attrOriginals.set(el, recs);
  if (shown !== value) el.setAttribute(attr, shown);
}

function processTree(root) {
  if (root.nodeType === Node.TEXT_NODE) { processText(root); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  if (/^(SCRIPT|STYLE)$/.test(root.tagName)) return;
  for (const attr of ATTRS) if (root.hasAttribute(attr)) processAttr(root, attr);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let n = walker.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) processText(n);
    else for (const attr of ATTRS) if (n.hasAttribute(attr)) processAttr(n, attr);
    n = walker.nextNode();
  }
}

function retranslateAll() {
  for (const [node, rec] of textOriginals) {
    if (!node.isConnected) { textOriginals.delete(node); continue; }
    applyText(node, rec.orig);
  }
  for (const [el, recs] of attrOriginals) {
    if (!el.isConnected) { attrOriginals.delete(el); continue; }
    for (const [attr, rec] of Object.entries(recs)) {
      const shown = translate(rec.orig);
      recs[attr] = { orig: rec.orig, shown };
      el.setAttribute(attr, shown);
    }
  }
  processTree(document.body);
}

let started = false;
export function initI18n() {
  if (started) return;
  started = true;
  document.documentElement.lang = current === 'pt' ? 'pt-BR' : current === 'zh' ? 'zh-CN' : current;
  processTree(document.body);
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') processText(m.target);
      else if (m.type === 'attributes') processAttr(m.target, m.attributeName);
      else m.addedNodes.forEach(processTree);
    }
  });
  observer.observe(document.body, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ATTRS,
  });
}

export function setLanguage(code) {
  if (!LANGUAGES.some((l) => l.code === code)) return;
  current = code;
  try { localStorage.setItem(STORAGE_KEY, code); } catch { /* ignore */ }
  document.documentElement.lang = code === 'pt' ? 'pt-BR' : code === 'zh' ? 'zh-CN' : code;
  retranslateAll();
}

export function hasChosenLanguage() {
  try { return Boolean(localStorage.getItem(STORAGE_KEY)); } catch { return true; }
}

// ---- Flags ----------------------------------------------------------------
const FLAGS = {
  gb: `<rect width="30" height="20" fill="#012169"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" stroke-width="1.6"/><path d="M15 0V20M0 10H30" stroke="#fff" stroke-width="6"/><path d="M15 0V20M0 10H30" stroke="#C8102E" stroke-width="3.4"/>`,
  fr: `<rect width="10" height="20" fill="#002395"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ED2939"/>`,
  it: `<rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#CE2B37"/>`,
  de: `<rect width="30" height="7" fill="#000"/><rect y="6.67" width="30" height="6.67" fill="#DD0000"/><rect y="13.33" width="30" height="6.67" fill="#FFCE00"/>`,
  es: `<rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/>`,
  cn: `<rect width="30" height="20" fill="#DE2910"/><polygon fill="#FFDE00" points="5,2 6.2,5.6 10,5.6 6.9,7.8 8.1,11.4 5,9.2 1.9,11.4 3.1,7.8 0,5.6 3.8,5.6"/><circle cx="11" cy="2.5" r="0.9" fill="#FFDE00"/><circle cx="13" cy="4.5" r="0.9" fill="#FFDE00"/><circle cx="13" cy="7.5" r="0.9" fill="#FFDE00"/><circle cx="11" cy="9.5" r="0.9" fill="#FFDE00"/>`,
  jp: `<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#BC002D"/>`,
  kr: `<rect width="30" height="20" fill="#fff"/><g transform="rotate(33.7 15 10)"><path d="M10 10a5 5 0 0 1 10 0z" fill="#CD2E3A"/><path d="M10 10a5 5 0 0 0 10 0z" fill="#0047A0"/><circle cx="12.5" cy="10" r="2.5" fill="#CD2E3A"/><circle cx="17.5" cy="10" r="2.5" fill="#0047A0"/></g><g fill="#000"><rect x="3" y="3" width="5" height="1"/><rect x="3" y="4.6" width="5" height="1"/><rect x="3" y="6.2" width="5" height="1"/><rect x="22" y="12.8" width="5" height="1"/><rect x="22" y="14.4" width="5" height="1"/><rect x="22" y="16" width="5" height="1"/><rect x="22" y="3" width="5" height="1"/><rect x="22" y="6.2" width="5" height="1"/><rect x="3" y="12.8" width="5" height="1"/><rect x="3" y="16" width="5" height="1"/></g>`,
  br: `<rect width="30" height="20" fill="#009C3B"/><polygon points="15,2 28,10 15,18 2,10" fill="#FFDF00"/><circle cx="15" cy="10" r="4.6" fill="#002776"/><path d="M10.6 9.2q4.4-1.4 8.8 1.4" stroke="#fff" stroke-width="0.9" fill="none"/>`,
};

function flagSvg(code) {
  return `<svg viewBox="0 0 30 20" width="60" height="40" style="display:block;border-radius:4px;box-shadow:0 1px 4px rgba(0,0,0,.5);" aria-hidden="true">${FLAGS[code]}</svg>`;
}

/** Shows the language picker overlay. Resolves once a language is chosen. */
export function showLanguagePicker() {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.setAttribute('translate', 'no');
    overlay.style.cssText = `position:fixed; inset:0; z-index:2147483000; display:flex; align-items:center; justify-content:center;
      background:rgba(20,10,4,0.82); font-family:'Lonos',system-ui,sans-serif; pointer-events:auto;`;
    const panel = document.createElement('div');
    panel.style.cssText = `background:#f6e3bf; border:4px solid #8e5b34; border-radius:18px; padding:clamp(12px,3vh,24px);
      width:min(640px,94vw); max-height:94vh; overflow:auto; box-sizing:border-box; box-shadow:0 10px 40px rgba(0,0,0,.6); text-align:center;`;
    const title = document.createElement('div');
    title.style.cssText = 'color:#5c3a21; font-size:clamp(20px,4vh,30px); margin-bottom:clamp(8px,2vh,16px);';
    // Use a non-translated multilingual heading so everyone recognizes it.
    title.textContent = '🌐 Language / Langue / Sprache / 语言 / 言語 / 언어';
    panel.appendChild(title);
    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:clamp(6px,1.5vh,12px);';
    for (const lang of LANGUAGES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = `display:flex; flex-direction:column; align-items:center; gap:6px; padding:clamp(6px,1.6vh,12px) 6px;
        background:${lang.code === current ? '#ffcf7a' : '#fff8e8'}; border:3px solid ${lang.code === current ? '#c8843c' : '#d8b98a'};
        border-radius:12px; cursor:pointer; color:#332014; font:18px system-ui,sans-serif;`;
      btn.innerHTML = `${flagSvg(lang.flag)}<span>${lang.name}</span>`;
      btn.addEventListener('click', () => {
        setLanguage(lang.code);
        overlay.remove();
        resolve(lang.code);
      });
      grid.appendChild(btn);
    }
    panel.appendChild(grid);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
  });
}
