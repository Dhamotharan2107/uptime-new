<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>

    <title>Sticky Notes Workspace</title>

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>

    <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&family=Inter:wght@300;400;500&display=swap" rel="stylesheet">

    <style>

        *{
            margin:0;
            padding:0;
            box-sizing:border-box;
        }

        body{
            font-family:'Inter',sans-serif;

            background:#0F0F1E;

            background-image:
            linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px);

            background-size:50px 50px;
            color: #FFFFFF;
            min-height:100vh;
            overflow:auto;

            padding-bottom:100px;
        }

        /* TOP BAR */

        .topbar{

            position:sticky;
            top:0;

            width:100%;

            backdrop-filter:blur(10px);

            background:rgba(15,15,30,0.8);

            z-index:999;

            padding:20px;

            display:flex;
            gap:15px;
            align-items:center;
            flex-wrap:wrap;
            border-bottom:1px solid rgba(255,255,255,0.08);
        }

        .topbar input,
        .topbar textarea,
        .topbar button{

            border:none;
            outline:none;

            border-radius:12px;

            padding:12px 16px;

            font-size:15px;
        }

        .topbar input,
        .topbar textarea{
            background:rgba(255,255,255,0.05);
            border: 1px solid rgba(255,255,255,0.1);
            color: white;
        }

        .topbar textarea{
            height:48px;
            resize:none;
        }

        .topbar button{
            background:#8B7EFF;
            color:white;
            font-weight: 600;

            cursor:pointer;

            transition:0.2s;
        }

        .topbar button:hover{
            transform:translateY(-2px);
        }

        /* HERO */

        .hero{
            padding:50px 30px 20px;
        }

        .hero h1{

            font-size:72px;
            line-height:0.95;

            font-family:'Cormorant Garamond',serif;
            font-weight:500;

            max-width:700px;

            color:#111;
        }

        .hero p{

            margin-top:20px;

            font-size:22px;

            color:#555;
        }

        /* BOARD */

        .board{
            position:relative;
            width:100%;
            min-height:100vh;
        }

        /* NOTE */

        .note{

            position:absolute;

            width:280px;
            min-height:320px;

            border-radius:6px;

            padding:28px;

            user-select:none;

            cursor:grab;

            box-shadow:
            0 15px 40px rgba(0,0,0,0.3);

            transition:
            box-shadow 0.2s,
            transform 0.15s;

            background: #1E1E2D;
            border: 1px solid rgba(255,255,255,0.1);
        }

        .note:hover{
            box-shadow:
            0 20px 60px rgba(139,126,255,0.2);
        }

        /* COLORS */

        .yellow, .green, .white, .pink {
            background: #1E1E2D !important;
            border-left: 4px solid #8B7EFF !important;
        }

        .green { border-left-color: #6BFFA8 !important; }
        .pink { border-left-color: #FF6B8A !important; }
        .yellow { border-left-color: #FFBD6B !important; }

        /* FLOAT */

        @keyframes float{

            0%{
                transform:translateY(0px);
            }

            50%{
                transform:translateY(-10px);
            }

            100%{
                transform:translateY(0px);
            }

        }

        /* NOTE HEADER */

        .label{

            font-size:11px;

            letter-spacing:3px;

            text-transform:uppercase;

            color:#8f8f8f;

            margin-bottom:20px;
        }

        .note h2{

            font-size:42px;

            line-height:1;

            margin-bottom:20px;

            font-family:'Cormorant Garamond',serif;
            font-weight:500;

            color:#111;
        }

        .note p{

            font-size:18px;

            line-height:1.6;

            color:#555;

            margin-bottom:25px;
        }

        /* DATE */

        .calendar{

            margin-top:20px;

            padding:12px;

            border:none;

            width:100%;

            border-radius:10px;

            background:rgba(255,255,255,0.7);

            font-size:15px;
        }

        /* DELETE */

        .delete-btn{

            margin-top:18px;

            width:100%;

            background:#111;

            color:white;

            border:none;

            padding:12px;

            border-radius:10px;

            cursor:pointer;
        }

        /* PIN */

        .pin{

            position:absolute;

            width:18px;
            height:18px;

            border-radius:50%;

            background:#d0a25b;

            top:-10px;
            left:50%;

            transform:translateX(-50%);

            box-shadow:
            0 2px 10px rgba(0,0,0,0.2);
        }

        /* MOBILE */

        @media(max-width:768px){

            .hero{
                padding:30px 20px;
            }

            .hero h1{
                font-size:42px;
            }

            .hero p{
                font-size:18px;
            }

            .topbar{
                flex-direction:column;
                align-items:stretch;
            }

            .topbar input,
            .topbar textarea,
            .topbar button{
                width:100%;
            }

            .note{

                width:90% !important;

                position:relative !important;

                top:auto !important;
                left:auto !important;

                margin:20px auto;

                animation:none;
            }

        }

    </style>

</head>

<body>

    <!-- TOPBAR -->

    <div class="topbar">

        <input type="text" id="titleInput" placeholder="Note title">

        <textarea id="descInput" placeholder="Write your note"></textarea>

        <button onclick="createNote()">
            Create Note
        </button>

    </div>

    <!-- HERO -->

    <div class="hero">

        <h1>
            A smarter workspace
            built for ideas.
        </h1>

        <p>
            Create draggable notes, add schedules,
            and organize your workflow visually.
        </p>

    </div>

    <!-- BOARD -->

    <div class="board" id="board">

        <!-- DEFAULT NOTE -->

        <div class="note yellow"
            style="top:280px; left:80px;">

            <div class="pin"></div>

            <div class="label">
                WORKSPACE
            </div>

            <h2>
                Browser Agent
            </h2>

            <p>
                Automate browser tasks,
                manage sessions,
                and build AI workflows.
            </p>

            <input type="date" class="calendar">

            <button class="delete-btn">
                Delete
            </button>

        </div>

    </div>

    <script>

        const board = document.getElementById("board");

        // COLORS

        const colors = [
            "yellow",
            "green",
            "white",
            "pink"
        ];

        // DRAG FUNCTION

        function makeDraggable(note){

            let isDragging = false;

            let offsetX = 0;
            let offsetY = 0;

            // DESKTOP

            note.addEventListener("mousedown",(e)=>{

                isDragging = true;

                offsetX =
                    e.clientX - note.offsetLeft;

                offsetY =
                    e.clientY - note.offsetTop;

                note.style.zIndex = 999;

            });

            document.addEventListener("mousemove",(e)=>{

                if(isDragging){

                    note.style.left =
                        `${e.clientX - offsetX}px`;

                    note.style.top =
                        `${e.clientY - offsetY}px`;

                }

            });

            document.addEventListener("mouseup",()=>{

                isDragging = false;

            });

            // MOBILE TOUCH

            note.addEventListener("touchstart",(e)=>{

                isDragging = true;

                const touch = e.touches[0];

                offsetX =
                    touch.clientX - note.offsetLeft;

                offsetY =
                    touch.clientY - note.offsetTop;

            });

            document.addEventListener("touchmove",(e)=>{

                if(isDragging){

                    const touch = e.touches[0];

                    note.style.left =
                        `${touch.clientX - offsetX}px`;

                    note.style.top =
                        `${touch.clientY - offsetY}px`;

                }

            });

            document.addEventListener("touchend",()=>{

                isDragging = false;

            });

        }

        // EXISTING NOTE

        document.querySelectorAll(".note")
        .forEach(note=>{

            makeDraggable(note);

        });

        // CREATE NOTE

        function createNote(){

            const title =
                document.getElementById("titleInput").value;

            const desc =
                document.getElementById("descInput").value;

            if(!title || !desc){

                alert("Enter title and description");

                return;
            }

            const note =
                document.createElement("div");

            const randomColor =
                colors[Math.floor(Math.random()*colors.length)];

            const randomRotate =
                Math.random() * 6 - 3;

            note.className =
                `note ${randomColor}`;

            note.style.top =
                `${300 + Math.random()*200}px`;

            note.style.left =
                `${50 + Math.random()*700}px`;

            note.style.transform =
                `rotate(${randomRotate}deg)`;

            note.innerHTML = `

                <div class="pin"></div>

                <div class="label">
                    CUSTOM NOTE
                </div>

                <h2>
                    ${title}
                </h2>

                <p>
                    ${desc}
                </p>

                <input
                    type="date"
                    class="calendar"
                >

                <button class="delete-btn">
                    Delete
                </button>

            `;

            board.appendChild(note);

            makeDraggable(note);

            // DELETE

            note.querySelector(".delete-btn")
            .addEventListener("click",()=>{

                note.remove();

            });

            // CLEAR INPUTS

            document.getElementById("titleInput").value = "";

            document.getElementById("descInput").value = "";

        }

        // DELETE DEFAULT

        document.querySelectorAll(".delete-btn")
        .forEach(btn=>{

            btn.addEventListener("click",(e)=>{

                e.target.closest(".note").remove();

            });

        });

    </script>

</body>

</html>