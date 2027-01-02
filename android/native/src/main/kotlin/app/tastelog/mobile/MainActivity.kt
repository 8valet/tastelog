package app.tastelog.mobile

import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.*
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.compose.animation.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.activity.viewModels

class MainActivity : ComponentActivity() {
    private val session by viewModels<Session>()
    private val phone = PhoneControls()

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        phone.receive(intent)
        receiveShare(session, intent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        phone.attach(this)
        val dark = androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(statusBarStyle=dark, navigationBarStyle=dark)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        if (savedInstanceState == null) {
            phone.receive(intent)
            receiveShare(session, intent)
        }
        setContent {
            val vm = session
            val demo=vm.data!=null && vm.preview
            SideEffect {
                if(demo) window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                else window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            }
            MaterialTheme(colorScheme=Scheme) {
                // NativeTheme already paints the opaque Ink background, including the
                // system bar areas. Keep the surface foreground without a second fill.
                CompositionLocalProvider(LocalContentColor provides Scheme.onBackground) {
                    PhoneGate(phone) {
                        LaunchedEffect(vm) { vm.restore() }
                        key(vm.generation) {
                            val pages=vm.pages
                            when {
                                vm.restoring -> Column(Modifier.fillMaxSize().safeDrawingPadding(),
                                    horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center) {
                                    Brand()
                                    Spacer(Modifier.height(16.dp))
                                    LinearProgressIndicator(Modifier.width(130.dp))
                                }
                                pages!=null -> CompositionLocalProvider(LocalArtwork provides vm.artwork) {
                                    Workspace(vm,pages)
                                    SharePrompt(vm,pages.library)
                                }
                                vm.connecting -> Login(vm)
                                else -> Start(vm)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable private fun Start(vm:Session) {
    val samples=remember { parseLibrary(Demo().snapshot()).titles }
    Column(Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        horizontalAlignment=Alignment.CenterHorizontally, verticalArrangement=Arrangement.Center){
        Brand()
        Spacer(Modifier.height(44.dp))
        Fan(samples.sortedBy{it.id.substringAfter(':').toIntOrNull()?:99}.take(5),null)
        Spacer(Modifier.height(32.dp))
        Text("Your shelf,\nwherever you go.",fontSize=34.sp,lineHeight=38.sp,fontWeight=FontWeight.Bold,
            letterSpacing=(-1.3).sp,textAlign=TextAlign.Center)
        Spacer(Modifier.height(16.dp))
        Text("Keep your place across movies, shows, anime, games, comics, books and music.",
            fontSize=16.sp,lineHeight=23.sp,color=Soft,textAlign=TextAlign.Center,modifier=Modifier.widthIn(max=320.dp))
        Spacer(Modifier.height(38.dp))
        Button(onClick={vm.connect(true)},enabled=!vm.busy,modifier=Modifier.widthIn(max=420.dp).fillMaxWidth().heightIn(min=54.dp),
            shape=RoundedCornerShape(16.dp)){ Text("Connect to my library",fontSize=16.sp,fontWeight=FontWeight.SemiBold) }
        Spacer(Modifier.height(10.dp))
        FilledTonalButton(onClick=vm::explore,enabled=!vm.busy,modifier=Modifier.widthIn(max=420.dp).fillMaxWidth().heightIn(min=52.dp),
            shape=RoundedCornerShape(16.dp)) {Text("Explore demo",fontSize=16.sp)}
        Spacer(Modifier.height(14.dp))
        Text("Fictional titles · No account needed",fontSize=13.sp,color=Soft)
        vm.error?.let { Text(it,Modifier.padding(top=12.dp),color=MaterialTheme.colorScheme.error) }
    }
}

@Composable private fun Login(vm:Session) {
    var site by remember { mutableStateOf(vm.recovery ?: vm.origin.orEmpty()) }
    var forget by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var reveal by remember { mutableStateOf(false) }
    val keyboard=LocalSoftwareKeyboardController.current
    val permission=rememberLauncherForActivityResult(RequestPermission()){}
    BackHandler { vm.connect(false) }
    Column(Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState())
        .padding(horizontal=22.dp,vertical=12.dp),horizontalAlignment=Alignment.CenterHorizontally) {
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
            ActionIcon(Icons.AutoMirrored.Rounded.ArrowBack,"Back",!vm.busy){vm.connect(false)}
            Spacer(Modifier.width(10.dp))
            Brand()
        }
        Column(Modifier.widthIn(max=430.dp).fillMaxWidth(),verticalArrangement=Arrangement.spacedBy(14.dp)){
            Spacer(Modifier.height(24.dp))
            Text("Open your library",fontWeight=FontWeight.Bold,fontSize=28.sp,letterSpacing=(-.7).sp)
            Text("Enter the HTTPS address of a TasteLog server you trust. Use its owner login.",color=Soft)
            OutlinedTextField(site,{site=it},Modifier.fillMaxWidth(),enabled=!vm.busy,label={Text("Server address")},
                placeholder={Text("https://shelf.example")},singleLine=true,shape=RoundedCornerShape(14.dp),
                keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Uri,imeAction=ImeAction.Next))
            OutlinedTextField(email,{email=it},Modifier.fillMaxWidth(),enabled=!vm.busy,label={Text("Email")},
                singleLine=true,shape=RoundedCornerShape(14.dp),
                keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Email,imeAction=ImeAction.Next))
            OutlinedTextField(password,{password=it},Modifier.fillMaxWidth(),enabled=!vm.busy,label={Text("Password")},
                singleLine=true,visualTransformation=if(reveal) VisualTransformation.None else PasswordVisualTransformation(),
                shape=RoundedCornerShape(14.dp),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),
                trailingIcon={ActionIcon(if(reveal) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                    if(reveal)"Hide password" else "Show password"){reveal=!reveal}})
            vm.error?.let {Text(it,Modifier.semantics{liveRegion=LiveRegionMode.Polite},color=MaterialTheme.colorScheme.error)}
            if(Build.VERSION.SDK_INT>=37 && vm.offline) {
                TextButton(onClick={permission.launch("android.permission.ACCESS_LOCAL_NETWORK")}){Text("Allow a local network connection")}
            }
            Button(onClick={keyboard?.hide();vm.login(site,email,password)},
                enabled=!vm.busy&&site.isNotBlank()&&email.isNotBlank()&&password.isNotEmpty(),
                modifier=Modifier.fillMaxWidth().heightIn(min=52.dp),shape=RoundedCornerShape(15.dp)) {
                if(vm.busy) CircularProgressIndicator(color=Soft,modifier=Modifier.size(22.dp))
                else Text("Sign in",fontWeight=FontWeight.SemiBold,fontSize=16.sp)
            }
            if ((vm.origin!=null || vm.recovery!=null || vm.unreadable) && !vm.busy) {
                TextButton(onClick={forget=true}){ Text("Forget saved session") }
            }
            if (forget) AlertDialog(onDismissRequest={forget=false},
                title={Text("Clear the saved session?")},
                text={Text("This deletes the offline copy, including any edits that haven’t synced.")},
                confirmButton={TextButton({forget=false;vm.leave()}){Text("Clear phone copy")}},
                dismissButton={TextButton({forget=false}){Text("Cancel")}})
        }
    }
}

@Composable private fun Workspace(vm:Session,pages:LibraryPages) {
    val lib=pages.library
    PhoneActions(vm)
    Reconnect(vm)
    val nav=vm.panels.lastOrNull()
    val host=remember { SnackbarHostState() }
    val holder=androidx.compose.runtime.saveable.rememberSaveableStateHolder()
    val index=pages.index
    val message=vm.message
    LaunchedEffect(message) {
        if(message!=null) { host.showSnackbar(message,duration=SnackbarDuration.Short);vm.message=null }
    }
    LifecycleResumeEffect(vm) {
        vm.returned()
        onPauseOrDispose {}
    }
    WorkspaceBack(vm)
    // Keep the window's Ink background visible through the scaffold.
    Scaffold(containerColor=Color.Transparent,contentWindowInsets=WindowInsets.safeDrawing,
        snackbarHost={SnackbarHost(host)},
        bottomBar={if(nav==null) Dock(vm)}) { inner ->
        Column(Modifier.fillMaxSize().padding(inner).consumeWindowInsets(inner)){
            val error=vm.error
            if (vm.editor == null && (vm.offline || vm.unsent > 0)) SyncBar(vm)
            else if(error!=null && vm.editor==null) Row(Modifier.fillMaxWidth().background(Sheet).padding(start=16.dp),verticalAlignment=Alignment.CenterVertically){
                Text(error,Modifier.weight(1f).semantics{liveRegion=LiveRegionMode.Polite},fontSize=14.sp,color=Paper)
                TextButton(onClick=vm::refresh,enabled=!vm.busy){Text("Refresh")}
            }
            // Root tabs share one screen. Only opening a detail page needs two layers.
            AnimatedContent(nav,transitionSpec={
                val enter = fadeIn(androidx.compose.animation.core.tween(160))
                val leave = fadeOut(androidx.compose.animation.core.tween(120))
                if (targetState != null) {
                    (enter + slideInHorizontally(androidx.compose.animation.core.tween(210)) { it/6 }) togetherWith leave
                } else enter togetherWith (leave + slideOutHorizontally(androidx.compose.animation.core.tween(175)) { it/6 })
            },label="Screen",modifier=Modifier.fillMaxSize().tabGestures(vm,nav == null)) { target ->
                val id=when(target){
                    is Panel.Details -> "title-"+target.workId
                    is Panel.ListPage -> "list-"+target.id
                    else -> target?.toString() ?: "tabs"
                }
                holder.SaveableStateProvider(id) {
                    when(target){
                        null -> LibraryTabs(vm,pages)
                        Panel.Settings -> Settings(vm,lib)
                        is Panel.Details -> Details(vm,index[target.workId],lib)
                        is Panel.ListPage -> ListPage(vm,lib.lists.find{it.id==target.id},index)
                    }
                }
            }
        }
    }
    if (vm.busy && vm.editor==null) LinearProgressIndicator(Modifier.statusBarsPadding().fillMaxWidth())
    val actions=EditorActions(vm.busy,vm.error,vm::submit,vm::dismiss,vm.blocked,vm::checkChanges)
    when(val editor=vm.editor) {
        Editor.Add -> AddSheet(vm,lib,actions)
        is Editor.Edit -> EditSheet(editor.item,actions)
        is Editor.Log -> LogSheet(editor.item,actions,editor.advance)
        is Editor.Reading -> ReadingSheet(editor.item,actions)
        is Editor.EditList -> ListSheet(lib,editor.list,actions,editor.include)
        is Editor.Place -> PlaceSheet(vm,lib,editor.item,actions)
        is Editor.Favorite -> FavoritePrompt(lib,editor.item,actions)
        null -> Unit
    }
}

@Composable private fun WorkspaceBack(vm: Session) {
    BackHandler(enabled = vm.editor == null && (vm.panels.isNotEmpty() || vm.section != Section.HOME)) {
        vm.back()
    }
}

@Composable private fun Dock(vm:Session) {
    val haptic=LocalHapticFeedback.current
    Column(Modifier.background(Color(0xFF101113))){
        HorizontalDivider(color=Line)
        Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal=4.dp,vertical=6.dp),
            verticalAlignment=Alignment.CenterVertically) {
            for(tab in Section.entries){
                if(tab==Section.DIARY) {
                    Box(Modifier.weight(1f),contentAlignment=Alignment.Center){
                        FilledIconButton({haptic.performHapticFeedback(HapticFeedbackType.LongPress);vm.open(Editor.Add)},
                            Modifier.size(50.dp), enabled=!vm.busy&&!vm.blocked) {
                            Icon(Icons.Rounded.Add,"Add title",Modifier.size(28.dp))
                        }
                    }
                }
                val icon=when(tab){
                    Section.HOME->Icons.Rounded.Home
                    Section.LIBRARY->Icons.Rounded.LocalLibrary
                    Section.DIARY->Icons.Rounded.DateRange
                    Section.LISTS->Icons.AutoMirrored.Rounded.List
                }
                Column(Modifier.weight(1f).heightIn(min=52.dp)
                    .semantics(mergeDescendants=true){selected = tab == vm.section}
                    .clickable(role=Role.Tab){if(tab != vm.section)vm.switch(tab)},
                    horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center){
                    Column(Modifier.graphicsLayer {
                        // Icon and caption don't overlap, so no translucent offscreen buffer is needed.
                        compositingStrategy = androidx.compose.ui.graphics.CompositingStrategy.ModulateAlpha
                        alpha = if (vm.section == tab) 1f else .68f
                    },
                        horizontalAlignment=Alignment.CenterHorizontally) {
                        Icon(icon,null,Modifier.size(23.dp),tint=Paper)
                        DockCaption(tab.caption)
                    }
                }
            }
        }
    }
}

@Composable internal fun DockCaption(caption: String) {
    // Share the narrowest tab width without splitting a word. The tab itself
    // retains its full hit target, selection state and accessible name.
    BasicText(caption, maxLines = 1, softWrap = false,
        style = LocalTextStyle.current.copy(color = Paper, fontSize = 11.sp, lineHeight = 16.sp,
            fontWeight = FontWeight.SemiBold, letterSpacing = 0.sp),
        autoSize = TextAutoSize.StepBased(minFontSize = 8.sp, maxFontSize = 11.sp, stepSize = .5.sp))
}
